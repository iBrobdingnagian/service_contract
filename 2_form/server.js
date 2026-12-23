"use strict";
// Local form for the services agreement kit. Listens on 127.0.0.1 only; every request that reads saved data or
// changes anything needs the random token the page carries, a local Host, a local Origin (POST) and JSON.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const KIT = path.resolve(__dirname, "..");
const paths = require(path.join(KIT, "3_build", "paths.js"));
// Started as "server.js" (the form on your own data) or "server.js --demo" (the form on fictional data). Anything
// else on the command line is refused: a mistyped --demo must not open the form on the real data.
const ARGS = process.argv.slice(2);
if (ARGS.some((a) => a !== "--demo")) { console.error("usage: server.js [--demo]"); process.exit(2); }
// demo mode: fictional provider, client, catalog and template in a folder of its own. demo.js checks that folder and
// sets every place the form will read or write, and it does so here, before anything that reads data is loaded: demo
// mode never reads or writes a personal data folder. Only the argument switches it on; no variable does.
const DEMO = ARGS.includes("--demo");
// the personal data the demo keeps out of (folders, and files named one by one), as the environment named it before
// the demo set its own places; and the working folder, which is never inside the kit
let PROTECTED = [];
try { PROTECTED = paths.protectedPlaces(); paths.checkWork(); } catch (e) { console.error(e.message); process.exit(1); }
if (DEMO) {
  try { Object.assign(process.env, require(path.join(__dirname, "demo.js")).prepareDemo()); }
  catch (e) { console.error(e.message); process.exit(1); }
} else {
  // the form on real data never takes the demo's client file from the environment
  delete process.env.SAK_DEMO_CLIENT_FILE;
  // the personal data folder, made on first use and kept for the user alone (a named one must be there already)
  try { paths.readyData(); } catch (e) { console.error(e.message); process.exit(1); }
}
const { make, CONTRACTS, DATA } = require(path.join(KIT, "3_build", "make_contract.js"));
const tools = require(path.join(KIT, "3_build", "tools.js"));
const { lookup } = require(path.join(KIT, "3_build", "vies.js"));
const { validate, validateCatalog, validateTemplate, TEMPLATE_KEYS, fmtMoney, SERVICE_CATS, SERVICE_UNITS, PENTEST_TYPES, LEAK_WORDS_FILE } = require(path.join(KIT, "3_build", "fill.js"));
const HOME = require("os").homedir();
const shown = (p) => (p.startsWith(HOME + path.sep) ? "~" + p.slice(HOME.length) : p);
const FIELDS_FILE = path.join(KIT, "1_templates", "fields.json");
const PROVIDER_FILE = process.env.SAK_PROVIDER_FILE ? path.resolve(process.env.SAK_PROVIDER_FILE) : path.join(DATA, "provider.json");
const CATALOG_FILE = process.env.SAK_CATALOG_FILE ? path.resolve(process.env.SAK_CATALOG_FILE) : path.join(DATA, "catalog.json");
const TEMPLATE_FILE = process.env.SAK_TEMPLATE_FILE ? path.resolve(process.env.SAK_TEMPLATE_FILE) : path.join(DATA, "template.json");
// in demo mode the page says so and starts with the demo client (the variable is set by demo.js, never read from outside)
const DEMO_CLIENT_FILE = DEMO ? path.resolve(process.env.SAK_DEMO_CLIENT_FILE) : null;
if (!DEMO) {
  // whatever names them, the files and folders of personal data are never inside the kit: a save there would go out
  // with the next copy of the kit
  try {
    for (const [p, what, folder] of [[PROVIDER_FILE, "the provider file"], [CATALOG_FILE, "the catalog file"], [TEMPLATE_FILE, "the template file"], [LEAK_WORDS_FILE, "the private word list"], [CONTRACTS, "the contracts folder", true]]) {
      paths.outsideScratch(paths.outsideKit(p, what), what);
      // a file is saved by making copies beside it, so the folder it is in counts as well: the file may be a link
      // that leads out of a folder which is itself in the kit or in the working folder's own trees
      if (!folder) paths.outsideScratch(paths.outsideKit(path.dirname(p), what), what);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
if (DEMO) {
  // a second look at the places the loaded programs really ended up with: none of them in the personal data
  const { real, within } = require(path.join(__dirname, "demo.js"));
  const inData = [CONTRACTS, PROVIDER_FILE, CATALOG_FILE, TEMPLATE_FILE, LEAK_WORDS_FILE, DEMO_CLIENT_FILE].filter((p) => [DATA, ...PROTECTED].some((q) => within(p, q) || within(real(p), real(q))));
  if (inData.length) { console.error(`demo mode needs its own data folder; these point into the personal data: ${inData.map(shown).join(", ")}`); process.exit(1); }
}
// what the page says at its top about this computer: a program that is missing
function notes() {
  return tools.missing().map((m) => `${m}. Μέχρι τότε δεν δημιουργείται σύμβαση.`);
}
const TOKEN = crypto.randomBytes(24).toString("hex");
const FOLDER_RE = /^\d{4}-\d{2}-\d{2}_[a-z0-9-]{1,40}(_draft)?(-\d{1,2})?$/;
const fields = () => JSON.parse(fs.readFileSync(FIELDS_FILE, "utf8")).fields;
// the demo has a port of its own, so that it can be open beside the form on real data
let PORT = Number(process.env.SAK_PORT || (DEMO ? 8790 : 8765));
let busy = false;

function send(res, code, body, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}
const okHost = (h) => h === `127.0.0.1:${PORT}` || h === `localhost:${PORT}`;
const okOrigin = (o) => o === `http://127.0.0.1:${PORT}` || o === `http://localhost:${PORT}`;
const tokenOk = (req) => {
  const t = String(req.headers["x-token"] || "");
  return t.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(TOKEN));
};
function body(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 200000) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch (e) { reject(new Error("bad JSON")); } });
    req.on("error", reject);
  });
}
// the demo client: only fields of the client group; a file that cannot be read gives an empty client, never a failed page
function demoClient() {
  const out = {};
  try {
    const raw = JSON.parse(fs.readFileSync(DEMO_CLIENT_FILE, "utf8"));
    for (const f of fields().filter((x) => x.group === "client")) if (typeof raw[f.key] === "string" || (raw[f.key] && typeof raw[f.key] === "object" && !Array.isArray(raw[f.key]))) out[f.key] = raw[f.key];
  } catch (e) { /* empty client */ }
  return out;
}
// write a private file in one step: a .new copy renamed over the old one, the old one kept as .bak
// keepBak(file) says whether the file now on disk is good enough to become the .bak; a damaged one is set aside as .damaged
// A copy beside the file (.new, .bak, .damaged) is always a file of its own: whatever has that name already (an older
// copy, or a link that leads somewhere else) is removed, never written through, and the copy is made only on a free name.
function saveFile(file, data, keepBak = () => true) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const free = (p) => { try { tools.patiently(() => fs.unlinkSync(p)); } catch (e) { if (e.code !== "ENOENT") throw e; } return p; };
  const tmp = free(`${file}.new`);
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600, flag: "wx" });
  if (fs.existsSync(file)) fs.copyFileSync(file, free(keepBak(file) ? `${file}.bak` : `${file}.damaged`), fs.constants.COPYFILE_EXCL);
  tools.patiently(() => fs.renameSync(tmp, file));
}
// the saved catalog; a damaged file gives an empty list and a message, never a failed page
function readCatalog() {
  if (!fs.existsSync(CATALOG_FILE)) return { items: [], problem: null };
  let r;
  try { r = validateCatalog(JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).items); }
  catch (e) { return { items: [], problem: "το αρχείο του καταλόγου δεν διαβάζεται· το προηγούμενο σωστό είναι στο catalog.json.bak" }; }
  return r.errors.length ? { items: [], problem: `ο αποθηκευμένος κατάλογος έχει λάθη (${r.errors[0]})· το προηγούμενο σωστό είναι στο catalog.json.bak` } : { items: r.items, problem: null };
}
// the saved contract template: { values, example } where example marks the first, untouched example template;
// missing: no template has been saved yet (a new installation), so the form shows the kit's indicative values
function readTemplate() {
  if (!fs.existsSync(TEMPLATE_FILE)) return { values: null, example: false, missing: true, problem: null };
  let raw, r;
  try { raw = JSON.parse(fs.readFileSync(TEMPLATE_FILE, "utf8")); r = validateTemplate(raw.values); }
  catch (e) { return { values: null, example: raw ? raw.example === true : false, problem: "το αρχείο του προτύπου δεν διαβάζεται· το προηγούμενο σωστό είναι στο template.json.bak" }; }
  if (r.errors.length) return { values: null, example: raw.example === true, problem: `το αποθηκευμένο πρότυπο έχει λάθη (${r.errors[0]})· το προηγούμενο σωστό είναι στο template.json.bak` };
  return { values: r.values, example: raw.example === true, problem: null };
}
// a contract number as the contract prints it (the same cleaning as the form's text check)
const canonNo = (s) => (typeof s === "string" ? s.normalize("NFC").replace(/\p{Zs}/gu, " ").trim().replace(/\s+/g, " ") : "");
// contract numbers already used: { no, afm, folder }. A values.json that cannot be read is skipped and its folder is
// listed in .unread: the number check does not cover it, and a build says so
function usedNumbers() {
  const out = [];
  out.unread = [];
  // every contract folder, also one whose record is missing or cannot be reached: that one is unread, not absent
  for (const n of contractFolders()) {
    try {
      const v = JSON.parse(fs.readFileSync(path.join(CONTRACTS, n, "_internal", "values.json"), "utf8"));
      if (canonNo(v.contract_no)) out.push({ no: canonNo(v.contract_no), afm: String(v.cli_afm || "").replace(/\s/g, ""), folder: n });
    } catch (e) { out.unread.push(n); }
  }
  return out;
}
// a provider value in the shape the form saves it: a pair of texts for a two-language field, a text for any other
const provFields = () => fields().filter((f) => f.group === "provider");
const provShape = (f, x) => (f.type === "pair" ? !!x && typeof x === "object" && !Array.isArray(x) && typeof x.el === "string" && typeof x.en === "string" : typeof x === "string");
// the saved provider details: { values, problem }. A file that cannot be read, or that holds a field in another shape
// than the form saves (edited by hand), gives no details and a message, never a failed page or a wrong field
function readProvider() {
  if (!fs.existsSync(PROVIDER_FILE)) return { values: {}, problem: null };
  try {
    const d = JSON.parse(fs.readFileSync(PROVIDER_FILE, "utf8"));
    if (d && typeof d === "object" && !Array.isArray(d)) {
      const wrong = provFields().find((f) => d[f.key] !== undefined && !provShape(f, d[f.key]));
      if (!wrong) return { values: d, problem: null };
      return { values: {}, problem: `το αρχείο με τα στοιχεία του παρόχου έχει λάθος στο πεδίο «${wrong.label}»· το προηγούμενο σωστό είναι στο provider.json.bak` };
    }
  } catch (e) { /* damaged: the message below */ }
  return { values: {}, problem: "το αρχείο με τα στοιχεία του παρόχου δεν διαβάζεται· το προηγούμενο σωστό είναι στο provider.json.bak" };
}
function nextNumber(year) {
  const re = new RegExp(`^${year}-(\\d{3,6})$`);   // longer numbers are not part of the sequence
  const max = Math.max(0, ...usedNumbers().map((u) => u.no.match(re)).filter(Boolean).map((m) => Number(m[1])));
  return `${year}-${String(max + 1).padStart(3, "0")}`;
}

// the live sums for the form, worked out by the same code that fills the contract
function check(values) {
  if (!Array.isArray(values.services) || values.services.length > 30) return { ok: false, errors: ["επιλέξτε έως 30 υπηρεσίες"], warnings: [] };
  const { errors, warnings, v } = validate(values, false);
  const mine = errors.filter((e) => ["services", "n_inst", "vat_rate", "consult_hours"].includes(e.key)).map((e) => (e.key === "services" ? e.msg : `${e.label}: ${e.msg}`));
  if (!v.services || v.fee_net === undefined) return { ok: false, errors: mine, warnings };
  const m = (c) => (c === undefined ? null : fmtMoney(c, "el"));
  return { ok: !mine.length, errors: mine, warnings, net: m(v.fee_net), vat: m(v.fee_vat), total: m(v.fee_total),
    split: Object.fromEntries(Object.entries(SERVICE_CATS).map(([id, c]) => [id, m(v[c.split])])),
    lines: v.services.map((l) => m(l.amount)), changed: v.services.map((l) => l.list_price !== null && l.list_price !== l.price), allowed_n: v.allowed_n || [], consult_hours: v.consult_hours,
    // what clause 2.2 will say about the penetration test ("" = the line is left out)
    pentest: v.pentest ? v.pentest_scope.el : "" };
}

// every contract folder, whether or not its record can be read (the number check names those it could not read)
function contractFolders() {
  if (!fs.existsSync(CONTRACTS)) return [];
  return fs.readdirSync(CONTRACTS).filter((n) => FOLDER_RE.test(n)).sort().reverse();
}
// the contracts the form can open again: those with a record
function contracts() {
  return contractFolders().filter((n) => fs.existsSync(path.join(CONTRACTS, n, "_internal", "values.json")));
}

const server = http.createServer(async (req, res) => {
  try {
    if (!okHost(req.headers.host)) return send(res, 421, { error: "host" });
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (req.method === "GET" && url.pathname === "/") {
      const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8").replace("__TOKEN__", TOKEN);
      return send(res, 200, html, "text/html; charset=utf-8");
    }
    if (!tokenOk(req)) return send(res, 403, { error: "token" });
    if (req.method === "GET") {
      if (url.pathname === "/api/fields") return send(res, 200, fields());
      if (url.pathname === "/api/provider") { const p = readProvider(); return send(res, 200, p.problem ? { problem: p.problem } : p.values); }
      if (url.pathname === "/api/contracts") return send(res, 200, contracts());
      if (url.pathname === "/api/template") return send(res, 200, { ...readTemplate(), keys: TEMPLATE_KEYS });
      if (url.pathname === "/api/suggest") {
        const year = url.searchParams.get("year");
        if (!/^20\d{2}$/.test(year || "")) return send(res, 400, { error: "year" });
        return send(res, 200, { contract_no: nextNumber(year) });
      }
      if (url.pathname === "/api/catalog") {
        const units = Object.fromEntries(Object.entries(SERVICE_UNITS).map(([id, u]) => [id, { label: u.label, max: u.max }]));
        const cats = Object.fromEntries(Object.entries(SERVICE_CATS).map(([id, c]) => [id, c.label]));
        const pentests = Object.fromEntries(Object.entries(PENTEST_TYPES).map(([id, p]) => [id, p.label]));
        return send(res, 200, { ...readCatalog(), units, cats, pentests });
      }
      if (url.pathname === "/api/info") return send(res, 200, { contracts: shown(CONTRACTS), provider: shown(PROVIDER_FILE), catalog: shown(CATALOG_FILE), template: shown(TEMPLATE_FILE),
        notes: notes(), demo: DEMO_CLIENT_FILE !== null, ...(DEMO_CLIENT_FILE ? { demo_client: demoClient() } : {}) });
      if (url.pathname === "/api/lookup") return send(res, 200, await lookup(url.searchParams.get("afm")));
      const m = url.pathname.match(/^\/api\/contracts\/([^/]+)\/values$/);
      if (m && contracts().includes(m[1])) return send(res, 200, JSON.parse(fs.readFileSync(path.join(CONTRACTS, m[1], "_internal", "values.json"), "utf8")));
      return send(res, 404, { error: "not found" });
    }
    if (req.method !== "POST") return send(res, 405, { error: "method" });
    if (!okOrigin(req.headers.origin)) return send(res, 403, { error: "origin" });
    if (!/^application\/json\b/.test(String(req.headers["content-type"] || ""))) return send(res, 415, { error: "content type" });
    const b = await body(req);
    if (url.pathname === "/api/provider") {
      // only the provider group, nothing else, is kept
      const out = {};
      for (const f of provFields()) if (b && b[f.key] !== undefined && provShape(f, b[f.key])) out[f.key] = f.type === "pair" ? { el: b[f.key].el, en: b[f.key].en } : b[f.key];
      saveFile(PROVIDER_FILE, out, () => !readProvider().problem);   // a damaged file never replaces the last good backup
      return send(res, 200, { ok: true, saved: Object.keys(out).length });
    }
    if (url.pathname === "/api/catalog") {
      // the whole list is checked; one bad row and nothing is saved
      const r = validateCatalog(b && b.items);
      if (r.errors.length) return send(res, 400, { ok: false, errors: r.errors });
      saveFile(CATALOG_FILE, { items: r.items }, () => !readCatalog().problem);
      return send(res, 200, { ok: true, saved: r.items.length, items: r.items });
    }
    if (url.pathname === "/api/template") {
      // only the template's own fields, in the form's shape; one bad value and nothing is saved
      const r = validateTemplate(b && b.values);
      if (r.errors.length) return send(res, 400, { ok: false, errors: r.errors });
      saveFile(TEMPLATE_FILE, { values: r.values, example: false }, () => !readTemplate().problem);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/check") {
      if (!b || typeof b.values !== "object" || b.values === null) return send(res, 400, { error: "values expected" });
      return send(res, 200, check(b.values));
    }
    if (url.pathname === "/api/make") {
      if (busy) return send(res, 409, { ok: false, errors: [{ msg: "τρέχει ήδη άλλη δημιουργία σύμβασης" }] });
      if (!b || typeof b.values !== "object" || typeof b.final !== "boolean") return send(res, 400, { error: "values and final expected" });
      // a final needs a template the owner has looked at, and a contract number no other client has
      const tpl = readTemplate();
      if (b.final && tpl.missing) return send(res, 200, { ok: false, errors: [{ msg: "Δεν υπάρχει ακόμα αποθηκευμένο πρότυπο: η φόρμα δείχνει τις ενδεικτικές τιμές του κιτ. Ελέγξτε τα πεδία και πατήστε «Αποθήκευση ως πρότυπο» πριν από το τελικό." }] });
      if (b.final && tpl.example) return send(res, 200, { ok: false, errors: [{ msg: "Το πρότυπο έχει ακόμα τις ενδεικτικές τιμές του κιτ. Ελέγξτε τα πεδία και πατήστε «Αποθήκευση ως πρότυπο» πριν από το τελικό." }] });
      if (b.final && tpl.problem) return send(res, 200, { ok: false, errors: [{ msg: `Το πρότυπο δεν διαβάζεται (${tpl.problem}). Ελέγξτε τα πεδία και πατήστε «Αποθήκευση ως πρότυπο» πριν από το τελικό.` }] });
      // a number already used for a known other client is refused in a final; a contract without ΑΦΜ (an early draft)
      // cannot be told apart, so it only gives a warning
      const no = canonNo(b.values.contract_no), afm = String(b.values.cli_afm || "").replace(/\s/g, "");
      const used = usedNumbers(), same = no ? used.filter((u) => u.no === no) : [];
      const clash = same.find((u) => u.afm && afm && u.afm !== afm);
      const unsure = same.find((u) => !u.afm || !afm);
      if (clash && b.final) return send(res, 200, { ok: false, errors: [{ key: "contract_no", label: "Αριθμός σύμβασης", msg: `χρησιμοποιείται ήδη για άλλον πελάτη (${clash.folder})` }] });
      busy = true;
      try {
        const r = make(b.values, { final: b.final });
        if (clash) (r.warnings = r.warnings || []).push(`Ο αριθμός σύμβασης ${no} χρησιμοποιείται ήδη για άλλον πελάτη (${clash.folder})`);
        else if (unsure) (r.warnings = r.warnings || []).push(`Ο αριθμός σύμβασης ${no} υπάρχει και στη σύμβαση ${unsure.folder}, χωρίς ΑΦΜ για σύγκριση· ελέγξτε ότι είναι ο ίδιος πελάτης`);
        // the number check is only as complete as the contracts it could read
        if (used.unread.length) (r.warnings = r.warnings || []).push(`Ο έλεγχος του αριθμού σύμβασης δεν καλύπτει ${used.unread.length === 1 ? "έναν φάκελο σύμβασης που δεν διαβάζεται" : `${used.unread.length} φακέλους συμβάσεων που δεν διαβάζονται`} (${used.unread.slice(0, 3).join(", ")}${used.unread.length > 3 ? " …" : ""})· ελέγξτε με το χέρι ότι ο αριθμός δεν έχει δοθεί εκεί`);
        return send(res, 200, { ok: r.ok, folder: r.folder, final: r.final, errors: r.errors, warnings: r.warnings });
      } finally { busy = false; }
    }
    if (url.pathname === "/api/open") {
      // the folder name is only looked up in the list; the path is built here
      if (!b || typeof b.folder !== "string" || !contracts().includes(b.folder)) return send(res, 400, { error: "folder" });
      return tools.open(path.join(CONTRACTS, b.folder), (e) => send(res, e ? 500 : 200, e ? { ok: false, error: "ο φάκελος δεν άνοιξε" } : { ok: true }));
    }
    return send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: "server error" });
  }
});

function listen(port, tries) {
  PORT = port;
  server.once("error", (e) => {
    if (e.code === "EADDRINUSE" && tries > 0) return listen(port + 1, tries - 1);
    console.error(e.message); process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => {
    const u = `http://127.0.0.1:${PORT}/`;
    console.log(`Φόρμα σύμβασης${DEMO ? " (DEMO, φανταστικά στοιχεία)" : ""}: ${u}  (Ctrl+C για τερματισμό)`);
    if (!DEMO) console.log(`Τα δεδομένα σας: ${DATA}`);
    for (const n of tools.missing()) console.log(`ΠΡΟΣΟΧΗ: ${n}`);
    if (!process.env.SAK_NO_OPEN) tools.open(u, (e) => { if (e) console.log(`Ο browser δεν άνοιξε μόνος του: ανοίξτε τη διεύθυνση ${u}`); });
    if (process.env.SAK_PRINT_TOKEN) console.log(`token ${TOKEN}`); // for the tests only
  });
}
listen(PORT, 10);
