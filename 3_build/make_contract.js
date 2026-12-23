"use strict";
// One contract from the form's values: check → fill → build (staged) → verify → PDF → move to the contracts folder.
// Nothing reaches the contracts folder unless every step passed. Usage: make_contract.js <values.json> [--final]
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { validate, fill, meta, isoDate, localToday, LEAK_WORDS_FILE } = require("./fill");

const paths = require("./paths");
const tools = require("./tools");

const KIT = paths.KIT;
// the working folder and the personal data folder: per user, outside the kit, whatever folder the kit itself is in
// (3_build/paths.js decides both, on every system)
const RUNTIME = paths.workDir();
const NODE = process.execPath;
const OUTFILES = ["services-agreement-el", "services-agreement-en", "approval-sheet-internal"];
const DATA = paths.dataDir();
const CONTRACTS = process.env.SAK_CONTRACTS ? path.resolve(process.env.SAK_CONTRACTS) : path.join(DATA, "contracts");
const there = (p) => { try { fs.lstatSync(p); return true; } catch (e) { return false; } };

const GREEK_LATIN = { α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "f", χ: "ch", ψ: "ps", ω: "o" };
function slugOf(name) {
  const s = String(name || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[α-ω]/g, (c) => GREEK_LATIN[c] || "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return /^[a-z0-9-]{1,40}$/.test(s) ? s : "client";
}

function run(cmd, args, timeout) {
  try {
    return { ok: true, out: execFileSync(cmd, args, { encoding: "utf8", timeout, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, NODE_PATH: paths.libDirs().join(path.delimiter) } }) };
  } catch (e) {
    return { ok: false, out: `${e.stdout || ""}${e.stderr || ""}${e.killed ? `\n(stopped after ${timeout / 1000} s)` : ""}` };
  }
}

// builder and checker messages in Greek for the form; the original English line is kept under it
const REFUSALS = [
  [/Annex 4/, "Η ανάλυση αμοιβής (Παράρτημα 4) δεν συμφωνεί με την αμοιβή ή την κατανομή"],
  [/not a real date/, "Μη έγκυρη ημερομηνία"],
  [/5\.2/, "Η κατανομή της αμοιβής (5.2) δεν συμφωνεί με την αμοιβή"],
  [/5\.1|instalment|VAT/, "Τα ποσά της αμοιβής ή των δόσεων δεν συμφωνούν"],
  [/Client name/, "Η επωνυμία του Πελάτη διαφέρει μεταξύ ελληνικού και αγγλικού"],
  [/Provider name/, "Η επωνυμία του Παρόχου διαφέρει μεταξύ ελληνικού και αγγλικού"],
  [/placeholder|\[●\]|final/i, "Το τελικό κείμενο έχει ακόμη κενά πεδία"],
  [/parity|number/i, "Οι αριθμοί του ελληνικού και του αγγλικού κειμένου δεν συμφωνούν"],
];
const greek = (line) => { const r = REFUSALS.find(([re]) => re.test(line)); return r ? r[1] : "Ο έλεγχος της σύμβασης απέτυχε"; };

// templates: another folder with instalments.md and lump-sum.md; today: a clock that gives the local day (both tests only)
function make(raw, { final = false, templates = path.join(KIT, "1_templates"), today = localToday } = {}) {
  const log = [];
  const { errors, warnings, v } = validate(raw, final, today());
  if (errors.length) return { ok: false, errors, warnings };
  // a program the build needs is not on this computer: said by name, before anything is staged
  const need = tools.missing();
  if (need.length) return { ok: false, errors: need.map((msg) => ({ key: "", label: "", msg })), warnings };
  const python = tools.python();
  fs.mkdirSync(path.join(RUNTIME, "staging"), { recursive: true });
  const lock = path.join(RUNTIME, "staging", ".lock");
  if (!takeLock(lock)) return { ok: false, errors: [{ key: "", label: "", msg: "τρέχει ήδη άλλη δημιουργία σύμβασης· δοκιμάστε σε λίγο" }], warnings };
  let stage = null, incoming = null;
  try {
    stage = fs.mkdtempSync(path.join(RUNTIME, "staging", "build-"));
    const tpl = fs.readFileSync(path.join(templates, v.mode === "lump" ? "lump-sum.md" : "instalments.md"), "utf8");
    const src = path.join(stage, "source.md");
    fs.writeFileSync(src, fill(tpl, v), { flag: "wx" });
    const metaFile = path.join(stage, "meta.json");
    fs.writeFileSync(metaFile, JSON.stringify(meta(v), null, 2), { flag: "wx" });
    const out = path.join(stage, "out");
    fs.mkdirSync(out);
    const args = [path.join(__dirname, "build_contract.js"), src, out, `--expect=${v.mode}`, `--meta=${metaFile}`];
    if (v.contract_no) args.push(`--no=${v.contract_no}`);
    if (v.sign_date) args.push(`--date=${isoDate(v.sign_date)}`);
    if (final) args.push("--final");
    const b = run(NODE, args, 120000);
    log.push("== build", b.out.trim());
    if (!b.ok) return refuse(b.out, log, warnings);
    const docs = OUTFILES.map((f) => path.join(out, `${f}.docx`));
    // the private word list (user names, internal names) lives with the personal data; without it only the built-in list is checked
    const leak = fs.existsSync(LEAK_WORDS_FILE) ? [`--leak-words=${LEAK_WORDS_FILE}`] : [];
    const ver = run(python.cmd, [...python.args, path.join(__dirname, "verify.py"), src, ...docs, ...leak], 120000);
    log.push("== verify", ver.out.trim());
    if (!ver.ok) return refuse(ver.out, log, warnings);
    // (the Word files hold files only, no folder entries: build_contract.js writes them so, and the check above read
    // the very files that are published)
    const pdf = run(tools.soffice(), [tools.profileArg(path.join(RUNTIME, "lo-profile")), "--headless", "--convert-to", "pdf", "--outdir", out, ...docs], 180000);
    log.push("== pdf", pdf.out.trim());
    for (const f of OUTFILES) {
      const p = path.join(out, `${f}.pdf`);
      if (!pdf.ok || !fs.existsSync(p) || fs.statSync(p).size < 1000) return refuse(`PDF ${f} was not made`, log, warnings, "Η μετατροπή σε PDF απέτυχε (LibreOffice)");
    }
    // publish: the whole folder is put together inside the contracts folder (.incoming-*), then renamed in one step to
    // <signing date or today>_<client>[_draft][-2…]; a failure on the way leaves no contract folder behind
    const day = v.sign_date ? isoDate(v.sign_date) : today();
    const base = `${day}_${slugOf(v.cli_name)}${final ? "" : "_draft"}`;
    fs.mkdirSync(CONTRACTS, { recursive: true, mode: 0o700 });
    incoming = fs.mkdtempSync(path.join(CONTRACTS, ".incoming-"));
    const internal = path.join(incoming, "_internal");
    fs.mkdirSync(internal);
    for (const f of OUTFILES) for (const ext of ["docx", "pdf"]) fs.copyFileSync(path.join(out, `${f}.${ext}`), path.join(incoming, `${f}.${ext}`), fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(src, path.join(internal, "source.md"), fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(path.join(internal, "values.json"), JSON.stringify(raw, null, 2), { flag: "wx" });
    fs.writeFileSync(path.join(internal, "build-log.txt"), log.join("\n") + "\n", { flag: "wx" });
    // a final that started before midnight is not published with yesterday as its signing date: looked at when the
    // folder is ready and only its renaming is left (a refusal here removes the folder, as any failure does)
    if (final && v.sign_date && isoDate(v.sign_date) < today())
      return refuse("the signing date passed while the contract was being built", log, warnings, "Η ημερομηνία υπογραφής πέρασε όσο γινόταν η δημιουργία (άλλαξε η ημέρα)· ελέγξτε την και δημιουργήστε ξανά το τελικό");
    // a name is ours only if mkdir created it; rename then replaces only that empty folder of ours, and fails
    // (ENOTEMPTY) if anything was put into it meanwhile, so no other folder is ever replaced
    let dir = null;
    for (let k = 1; k <= 99 && !dir; k++) {
      const d = path.join(CONTRACTS, k === 1 ? base : `${base}-${k}`);
      if (tools.WIN) {
        // Windows never renames a folder onto a name that is there, so nothing can be replaced and no folder is made
        // first: a name that is taken, now or by the time of the rename, is passed over. A rename refused for another
        // reason (a scanner holding one of the new files) is tried again for a moment.
        if (there(d)) continue;
        try { tools.patiently(() => fs.renameSync(incoming, d), () => !there(d)); } catch (e) { if (there(d)) continue; throw e; }
      } else {
        try { fs.mkdirSync(d); } catch (e) { if (e.code === "EEXIST") continue; throw e; }
        try { fs.renameSync(incoming, d); } catch (e) { try { fs.rmdirSync(d); } catch (_) { /* not empty: leave it */ } throw e; }
      }
      dir = d; incoming = null;
    }
    if (!dir) throw new Error("no free folder name");
    return { ok: true, dir, folder: path.basename(dir), final, warnings };
  } catch (e) {
    return refuse(String(e && e.stack || e), log, warnings, "Απρόσμενο σφάλμα κατά τη δημιουργία");
  } finally {
    // each cleanup on its own: a failure here never hides the result and never keeps the lock
    for (const p of [stage, incoming]) if (p) { try { fs.rmSync(p, tools.RM); } catch (e) { console.error(`cleanup: ${e.message}`); } }
    try { fs.rmSync(lock, tools.RM); } catch (e) { console.error(`lock release: ${e.message}`); }
  }
}

// one build at a time across processes. A lock is taken only from an owner that is gone (dead pid, or no pid
// written a minute after creation); a live owner is never evicted. Takeovers are serialised by a second
// exclusive directory, and a normal acquirer cannot replace an existing lock, so two takers cannot both win.
function takeLock(lock) {
  try {
    fs.mkdirSync(lock);
    // a takeover guard left by a crash (after it removed .lock) keeps everyone out: fail closed
    if (fs.existsSync(`${lock}.takeover`)) { fs.rmSync(lock, tools.RM); return false; }
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    if (!ownerGone(lock)) return false;
    const take = `${lock}.takeover`;
    // a takeover lasts milliseconds; one that exists is never removed here (fail closed). If a crash ever leaves it
    // behind, builds report "busy" until it is deleted by hand (path in the README).
    try { fs.mkdirSync(take); } catch (t) { if (t.code !== "EEXIST") throw t; return false; }
    try {
      if (!ownerGone(lock)) return false;            // checked again while holding the takeover
      fs.rmSync(lock, tools.RM);
      try { fs.mkdirSync(lock); } catch (m) { if (m.code === "EEXIST") return false; throw m; }
    } finally { fs.rmSync(take, tools.RM); }
  }
  fs.writeFileSync(path.join(lock, "pid"), String(process.pid));
  return true;
}
function ownerGone(lock) {
  let pid = 0, age = 0;
  try { pid = Number(fs.readFileSync(path.join(lock, "pid"), "utf8")); } catch (_) { /* not written yet */ }
  try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch (_) { return false; }
  if (!(pid > 0)) return age > 60000;
  try { process.kill(pid, 0); return false; } catch (k) { return k.code !== "EPERM"; }
}
function refuse(text, log, warnings, msg) {
  const line = (String(text).split("\n").find((l) => /REFUSED|missing|problem|differ|leak|error/i.test(l)) || String(text).split("\n")[0] || "").trim().slice(0, 400);
  return { ok: false, errors: [{ key: "", label: "", msg: msg || greek(line), detail: line }], warnings, log: log.join("\n").slice(-4000) };
}

module.exports = { make, slugOf, CONTRACTS, DATA, RUNTIME };

if (require.main === module) {
  const [vals, ...rest] = process.argv.slice(2);
  if (!vals || rest.some((a) => a !== "--final")) { console.error("usage: make_contract.js <values.json> [--final]"); process.exit(2); }
  // The places, checked as the form checks them, whatever else is named: the working folder and every place of
  // personal data are outside the kit, and a folder SAK_DATA_DIR names is there (a mistyped name stops here: it would
  // otherwise be made, and the contract built without the private word list). The usual data folder is made only
  // when the contracts go into it.
  try {
    paths.checkWork(); paths.checkData();
    for (const [p, what] of [[CONTRACTS, "the contracts folder"], [LEAK_WORDS_FILE, "the private word list"]]) paths.outsideScratch(paths.outsideKit(p, what), what);
    if (!process.env.SAK_CONTRACTS) paths.readyData();
  } catch (e) { console.error(e.message); process.exit(1); }
  const r = make(JSON.parse(fs.readFileSync(vals, "utf8")), { final: rest.includes("--final") });
  for (const w of r.warnings || []) console.error("warning:", w);
  if (!r.ok) { for (const e of r.errors) console.error(`${e.label ? e.label + ": " : ""}${e.msg}${e.detail ? `\n  ${e.detail}` : ""}`); process.exit(1); }
  console.log(r.dir);
}
