"use strict";
// Kit tests, for Windows, macOS and Linux. Usage: node run_tests.js [--quick]   (--quick skips the ten builds with PDFs)
// Writes only to a temporary folder under the kit's working folder; never to a personal data folder. Reads the
// personal data folders (when there are any) only to check that none of it is in the kit.
// The sample's signing date is the day the tests start: a run that crosses midnight fails loudly on the date checks
// and passes when run again.
//   SAK_EXPECT_PRIVATE=1  fails when no personal data was found to compare the kit with (for the computer that has it)
//   SAK_EXPECT_SKIPS=<n>  fails when the number of cases this system cannot run is not n (for the automatic runs)
const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");

const HERE = __dirname, BUILD = path.resolve(HERE, ".."), KIT = path.resolve(BUILD, "..");
const paths = require(path.join(BUILD, "paths.js"));
const tools = require(path.join(BUILD, "tools.js"));
const WIN = process.platform === "win32";
// where the environment pointed the kit before the tests took over: the privacy check compares those places too
const OUTER = { data: process.env.SAK_DATA_DIR, provider: process.env.SAK_PROVIDER_FILE, contracts: process.env.SAK_CONTRACTS, words: process.env.SAK_LEAK_WORDS_FILE, template: process.env.SAK_TEMPLATE_FILE };
// every personal data folder there may be on this computer (the usual one, and the one the environment named):
// the tests keep out of all of them
let PERSONAL;
// (… and none of them, nor a file or folder named one by one, may be inside the working folder's own trees, which
// the builds of the tests empty as the form's builds do)
try { PERSONAL = paths.protectedData(); paths.checkWork(); for (const p of paths.protectedPlaces()) paths.outsideScratch(p, "a place of personal data"); } catch (e) { console.error(`${e.message}: nothing was run`); process.exit(1); }
const RUNTIME = paths.workDir();
// the tests write under the kit's working folder: not if that folder leads into the personal data
{
  const demo = require(path.join(KIT, "2_form", "demo.js"));
  const into = [RUNTIME, path.join(RUNTIME, "staging"), path.join(RUNTIME, "lo-profile")].filter((p) => PERSONAL.some((q) => demo.within(p, q) || demo.within(demo.real(p), demo.real(q))));
  if (into.length || demo.RUNTIME !== RUNTIME) { console.error("the kit's working folder leads into a personal data folder, or is not where the form expects it: nothing was run"); process.exit(1); }
}
{
  const need = tools.missing();
  if (need.length) { console.error(`this computer cannot run the tests yet:\n  ${need.join("\n  ")}`); process.exit(1); }
}
const PY = tools.python();
fs.mkdirSync(RUNTIME, { recursive: true });
const TMP = fs.mkdtempSync(path.join(RUNTIME, "test-"));
// the tests are never the demo, whatever the shell that started them had set
for (const k of ["SAK_DEMO_DIR", "SAK_DEMO_CLIENT_FILE"]) delete process.env[k];
// a personal data folder of the tests' own, so that nothing they start can fall back on a real one. Its name has a
// space and Greek letters: a user's folder may have both
process.env.SAK_DATA_DIR = path.join(TMP, "δεδομένα δοκιμής");
fs.mkdirSync(process.env.SAK_DATA_DIR);
process.env.SAK_CONTRACTS = path.join(TMP, "contracts");
// a private word list of the tests' own (set before fill.js is loaded): a real entry, a comment, a too-short entry,
// a line for the kit's privacy test only, and an entry written with a separate accent mark
process.env.SAK_LEAK_WORDS_FILE = path.join(TMP, "leak-words.txt");
fs.writeFileSync(process.env.SAK_LEAK_WORDS_FILE, "# test list\nzzleakword\nab\nkit:zzkitonly\nE\u0301lodiezz\n");
// the kit's own made-up tax numbers (test sample and demo data)
const FICTIONAL_AFM = { prov: "123456783", cli: "987654324" };
const { validate, validateCatalog, validateTemplate, TEMPLATE_KEYS, NOT_TEMPLATE_KEYS, FIELDS, fill, afmOk, ibanOk, addMonths, localToday } = require(path.join(BUILD, "fill.js"));
const { make } = require(path.join(BUILD, "make_contract.js"));
const QUICK = process.argv.includes("--quick");
const SAMPLE = JSON.parse(fs.readFileSync(path.join(HERE, "sample-final.json"), "utf8"));
// a signing date that has passed is refused in a final: the sample is always signed today (its start date stays fixed,
// and a start before the signing only warns)
SAMPLE.sign_date = localToday();
const TPL = (m) => fs.readFileSync(path.join(KIT, "1_templates", m === "lump" ? "lump-sum.md" : "instalments.md"), "utf8");
// three one-off lines, one per category, with the given amounts in euro
const svc = (h, s, c) => [["Φιλοξενία", "Hosting", "hosting", h], ["Έλεγχος ασφάλειας", "Security testing", "security", s], ["Συμβουλευτική", "Consulting", "consulting", c]]
  .filter((x) => x[3]).map(([el, en, cat, a]) => ({ name: { el, en }, cat, unit: "once", qty: "1", price: String(a), list_price: String(a) }));
let pass = 0, failed = 0;
const ok = (cond, name) => { if (cond) pass++; else { failed++; console.log("FAIL", name); } };
// A case this system cannot run (it cannot make a link, or take a folder away from its own user) is not counted as
// passed: it is named and counted, and the count is printed at the end. What the system can do is found by trying it.
const skipped = [];
const skip = (why, name) => { skipped.push(`${name} (${why})`); };
let COMPARED = null;      // how many personal data files the kit was compared with (the privacy test sets it)
const CAN = (() => {
  const d = fs.mkdtempSync(path.join(TMP, "can-"));
  const tried = (fn) => { try { return fn() !== false; } catch (e) { return false; } };
  fs.writeFileSync(path.join(d, "file"), "x"); fs.mkdirSync(path.join(d, "folder"));
  fs.mkdirSync(path.join(d, "sealed")); fs.writeFileSync(path.join(d, "sealed", "in"), "x");
  const can = {
    // links to a file, to a folder and to nothing
    symlink: tried(() => { fs.symlinkSync(path.join(d, "file"), path.join(d, "l1")); fs.symlinkSync(path.join(d, "folder"), path.join(d, "l2")); fs.symlinkSync(path.join(d, "nothing"), path.join(d, "l3")); return fs.lstatSync(path.join(d, "l3")).isSymbolicLink() && fs.statSync(path.join(d, "l2")).isDirectory(); }),
    // a second name for a file
    hardlink: tried(() => { fs.linkSync(path.join(d, "file"), path.join(d, "h1")); return fs.statSync(path.join(d, "file")).nlink === 2; }),
    // a folder its own user cannot enter (not on Windows, and not for an administrator account)
    seal: tried(() => { fs.chmodSync(path.join(d, "sealed"), 0o000); try { fs.readFileSync(path.join(d, "sealed", "in")); return false; } catch (e) { return true; } finally { fs.chmodSync(path.join(d, "sealed"), 0o700); } }),
    // files and folders that only their user can read
    modes: tried(() => { fs.chmodSync(path.join(d, "file"), 0o600); return (fs.statSync(path.join(d, "file")).mode & 0o777) === 0o600; }),
  };
  fs.rmSync(d, { recursive: true, force: true });
  return can;
})();
const NO = { symlink: "this system does not let this user make links", hardlink: "this system gives a file no second name here", seal: "a folder cannot be closed to its own user here", modes: "this system keeps no permissions of that kind" };
// a home folder for a program the tests start: both names a system may read it from
const HOME_AS = (home) => ({ HOME: home, USERPROFILE: home });
// a file that only its user can read, where the system keeps such permissions (asked once, counted once)
const mode600 = (f) => !CAN.modes || (fs.statSync(f).mode & 0o777) === 0o600;
if (!CAN.modes) skip(NO.modes, "server: saved files are the user's alone (mode 600)");
// One of the kit's launchers, as a double click would start it: the .bat file through the Windows command
// interpreter, the .command file through sh. Nothing can be typed into it (a "pause" in a .bat file returns at once).
// every program the tests start is remembered, so that a test that breaks off does not leave one running
const CHILDREN = new Set();
const mine = (child) => { CHILDREN.add(child); child.once("exit", () => CHILDREN.delete(child)); return child; };
const launch = (name, env) => mine(WIN
  ? spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `""${path.join(KIT, "2_form", `${name}.bat`)}""`], { env, stdio: ["ignore", "pipe", "pipe"], windowsVerbatimArguments: true, windowsHide: true })
  : spawn("/bin/sh", [path.join(KIT, "2_form", `${name}.command`)], { env, stdio: ["ignore", "pipe", "pipe"] }));
// asks a program the tests started to end, with everything it started itself (on Windows the launcher is the command
// interpreter and the form is its child)
const kill = (child) => { if (WIN) { try { execFileSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" }); return; } catch (e) { /* the plain way, below */ } } child.kill(); };
// Stops such a program and says whether it really ended (its files can be removed only then). No answer in ten
// seconds counts as not ended.
const stop = (child) => new Promise((resolve) => {
  if (child.exitCode !== null || child.signalCode !== null) return resolve(true);
  const timer = setTimeout(() => resolve(false), 10000);
  child.once("exit", () => { clearTimeout(timer); resolve(true); });
  kill(child);
});
// Has a form the tests started really gone? Its process ended, and nothing answers at its address any more (the
// second matters on Windows, where the launcher that was stopped and the form are two programs).
// (only a refused connection counts as gone: an address that accepts, stays silent or fails some other way does not)
const listening = (port) => new Promise((resolve) => {
  const s = require("net").connect({ port, host: "127.0.0.1" });
  const done = (v) => { s.destroy(); resolve(v); };
  s.setTimeout(2000, () => done("silent"));
  s.once("connect", () => done("open"));
  s.once("error", (e) => done(e.code === "ECONNREFUSED" ? "closed" : "error"));
});
const gone = async (child, port) => {
  const ended = await stop(child);
  for (let k = 0; k < 24; k++) {
    if (await listening(port) === "closed") return ended;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
};

// Applies a diff in the plain format of diff ("3c3", "< old", "---", "> new") to a text: the result, or null when the
// diff does not fit the text. No program outside Node is needed, and every system gives the same answer.
function applyDiff(text, diff) {
  const src = text.split("\n"), out = [], d = diff.split("\n");
  if (d[d.length - 1] === "") d.pop();
  let at = 0;      // lines of the text already copied or dropped
  for (let i = 0; i < d.length;) {
    const m = d[i++].match(/^(\d+)(?:,(\d+))?([acd])(\d+)(?:,(\d+))?$/);
    if (!m) return null;
    const l1 = Number(m[1]), l2 = Number(m[2] || m[1]), kind = m[3], added = kind === "d" ? 0 : Number(m[5] || m[4]) - Number(m[4]) + 1;
    const upto = kind === "a" ? l1 : l1 - 1;         // the lines that stay before this change
    if (upto < at || l2 > src.length) return null;
    while (at < upto) out.push(src[at++]);
    if (kind !== "a") for (let k = l1; k <= l2; k++, i++, at++) if (d[i] !== `< ${src[k - 1]}`) return null;
    if (kind === "c" && d[i++] !== "---") return null;
    for (let k = 0; k < added; k++, i++) { if (d[i] === undefined || !d[i].startsWith("> ")) return null; out.push(d[i].slice(2)); }
  }
  while (at < src.length) out.push(src[at++]);
  return out.join("\n");
}

// 1. regression: empty values reproduce the reviewed sources except the known, reviewed rewordings (golden diff)
for (const [mode, fx] of [["instalments", "instalments-2026-12-20.md"], ["lump", "lump-sum-2026-12-20.md"]]) {
  const { errors, v } = validate(mode === "lump" ? { mode, services: svc(20000, 20000, 10000) } : { services: svc(20000, 20000, 10000) }, false);
  ok(!errors.length, `empty ${mode} validates`);
  const filled = fill(TPL(mode), v);
  const cut = (t) => t.slice(t.indexOf("## Μέρος Α"));
  const reviewed = cut(fs.readFileSync(path.join(HERE, "fixtures", fx), "utf8")), now = cut(filled);
  const golden = path.join(HERE, "golden", `${mode}.diff`);
  // writing the golden diff again (after a reviewed change of the text) needs the program diff; checking it does not
  if (process.env.SAK_WRITE_GOLDEN) {
    const a = path.join(TMP, `fx-${mode}.md`), b = path.join(TMP, `fill-${mode}.md`);
    fs.writeFileSync(a, reviewed); fs.writeFileSync(b, now);
    let d = "";
    try { execFileSync("diff", [a, b], { encoding: "utf8" }); } catch (e) { d = e.stdout; }
    fs.mkdirSync(path.dirname(golden), { recursive: true }); fs.writeFileSync(golden, d);
  }
  // the reviewed differences, applied to the reviewed text, must give today's text exactly: a line that changed
  // without review, in either of them, does not fit
  ok(fs.existsSync(golden) && applyDiff(reviewed, fs.readFileSync(golden, "utf8")) === now, `regression: the reviewed golden diff of ${mode}, applied to the reviewed text, gives exactly today's text`);
}

// 2. drift: the two templates differ only in the payment clauses
{
  const lines = (m) => TPL(m).split("\n");
  const A = lines("instalments"), B = lines("lump");
  const allowed = /^(4\.12|5\.3|5\.4|5\.7|6\.4|10\.2|12\.9) |\{\{inst_table\}\}|^Αν η διαθεσιμότητα|^If availability|^# /;
  const onlyA = A.filter((l) => !B.includes(l) && l.trim() && !allowed.test(l));
  const onlyB = B.filter((l) => !A.includes(l) && l.trim() && !allowed.test(l));
  ok(!onlyA.length && !onlyB.length, `templates drift outside the payment clauses: ${JSON.stringify([...onlyA, ...onlyB].map((l) => l.slice(0, 60)))}`);
}

// 3. validation refusals (each must name the field)
const refuse = (patch, key, name, final = true) => {
  const { errors } = validate({ ...SAMPLE, ...patch }, final);
  ok(errors.some((e) => e.key === key), `refused: ${name} → ${JSON.stringify(errors.map((e) => e.key))}`);
};
ok(!validate(SAMPLE, true).errors.length, "the sample validates as final");
refuse({ cli_afm: "123456789" }, "cli_afm", "bad AFM check digit");
refuse({ iban: "GR1601101250000000012300696" }, "iban", "bad IBAN");
refuse({ cli_address: "Οδός [Α] 1" }, "cli_address", "bracket in text");
refuse({ cli_address: "see http://x.gr" }, "cli_address", "web address");
refuse({ cli_address: "Οδός «Α» 1" }, "cli_address", "guillemets");
refuse({ cli_doy: "Α {{x}}" }, "cli_doy", "braces");
refuse({ cli_address: "Οδός 1.5" }, "cli_address", "digit.digit in neutral text");
refuse({ n_inst: "3" }, "n_inst", "instalments not equal to the cent");
refuse({ n_inst: "12" }, "n_inst", "12 instalments");
// contract template
{
  const own = FIELDS.filter((f) => f.group !== "provider" && f.group !== "client").map((f) => f.key);
  ok(own.every((k) => TEMPLATE_KEYS.includes(k) !== NOT_TEMPLATE_KEYS.includes(k)) && [...TEMPLATE_KEYS, ...NOT_TEMPLATE_KEYS].every((k) => own.includes(k)),
    "template: every non-provider, non-client field is in exactly one of the template lists");
  ok(!TEMPLATE_KEYS.some((k) => /^(cli_|prov_)|contract_no|_date$/.test(k)), "template: no client, provider, number or date field");
  const t = validateTemplate({ res_vcpu: "8", hosted_systems: { el: "εφαρμογές", en: "applications" }, pentest: false, services: SAMPLE.services });
  ok(!t.errors.length && t.values.services[0].price === "1.250,00" && t.values.services[0].qty === "12" && t.values.res_vcpu === "8", "template: kept in the form's shape, prices as text not cents");
  ok(!("pentest" in t.values) && !("pentest_scope" in t.values) && t.values.services[2].pentest === "external" && !("pentest" in t.values.services[0]),
    "template: the old typed penetration test fields are dropped without an error; a line keeps its type");
  ok(!validateTemplate({ pentest: true, pentest_scope: { el: "εξωτερική / εσωτερική / εφαρμογής", en: "external / internal / application" } }).errors.length, "template: one saved with the old penetration test fields still loads");
  ok(!validateTemplate({ res_vcpu: "8" }).errors.length, "template: no service lines is allowed");
  ok(validateTemplate({ cli_name: "ΔΟΚΙΜΗ ΑΕ" }).errors.length === 1, "template: a client field is refused");
  ok(validateTemplate({ contract_no: "2027-001" }).errors.length === 1, "template: the contract number is refused");
  ok(validateTemplate({ pay_days: [15] }).errors.length === 1, "template: a value of the wrong shape is refused");
  ok(validateTemplate({ hosted_systems: { el: "α", en: "a", x: "1" } }).errors.length === 1, "template: a pair with an extra key is refused");
  ok(validateTemplate({ res_vcpu: "abc" }).errors.length === 1, "template: a bad value is refused");
  ok(validateTemplate({ services: [{ ...SAMPLE.services[0], qty: "13" }] }).errors.length === 1, "template: a bad service line is refused");
  ok([2, 3, 6, 7, 9, 11].every((n) => !validateTemplate({ n_inst: String(n), services: [] }).errors.length), "template: without lines any instalment count is allowed (no fee yet)");
  const nt = validateTemplate({ hosted_systems: { el: "1\n2", en: "1 2" }, res_vcpu: " 8 " });
  ok(!nt.errors.length && nt.values.hosted_systems.el === "1 2" && nt.values.res_vcpu === "8", `template: text stored as it prints, one line, trimmed ${JSON.stringify(nt.errors)}`);
}
// services (Annex 4)
const line = (o) => ({ services: [...SAMPLE.services.slice(0, 4), { ...SAMPLE.services[4], ...o }] });
refuse({ services: [] }, "services", "no services");
refuse({ services: undefined }, "services", "services missing", false);
refuse(line({ qty: "13", unit: "month" }), "services", "13 months");
refuse(line({ qty: "2", unit: "year" }), "services", "2 years");
refuse(line({ qty: "0" }), "services", "quantity 0");
refuse(line({ price: "10,005" }), "services", "price with 3 decimals");
refuse(line({ price: "0" }), "services", "price 0");
refuse(line({ cat: "other" }), "services", "unknown category");
refuse(line({ unit: "week" }), "services", "unknown unit");
refuse(line({ name: { el: "Δόσεις υποστήριξης", en: "Support" } }), "services", "instalment word in a Greek name");
refuse(line({ name: { el: "Υποστήριξη", en: "Support instalment" } }), "services", "instalment word in an English name");
refuse(line({ name: { el: "Υποστήριξη [Α]", en: "Support" } }), "services", "bracket in a name");
refuse(line({ name: { el: "Υποστήριξη artifact", en: "Support" } }), "services", "refused word in a name");
refuse(line({ name: { el: "Υποστήριξη ZZLeakWord", en: "Support" } }), "services", "a word of the private list in a name");
refuse({ cli_address: "Οδός zzleakword 1, 10000 Αθήνα" }, "cli_address", "a word of the private list in a text field");
ok(!validate({ ...SAMPLE, cli_address: "Οδός ab 1, 10000 Αθήνα" }, true).errors.length, "private list: an entry under 4 characters and a comment line are ignored");
refuse({ cli_address: "Οδός \u00c9LODIEZZ 1, 10000 Αθήνα" }, "cli_address", "a word of the private list in another spelling (composed accent, capitals)");
refuse({ cli_address: "Οδός elodiezz 1, 10000 Αθήνα" }, "cli_address", "a word of the private list without its accent");
ok(!validate({ ...SAMPLE, cli_address: "Οδός zzkitonly 1, 10000 Αθήνα" }, true).errors.length, "private list: a line kept for the kit's privacy test (kit:) is not a contract word");
// the list is read again when it changes: the running form follows it
ok(!validate({ ...SAMPLE, cli_address: "Οδός zzaddedlater 1, 10000 Αθήνα" }, true).errors.length, "private list: a word not on it yet is accepted");
fs.appendFileSync(process.env.SAK_LEAK_WORDS_FILE, "zzaddedlater\n");
refuse({ cli_address: "Οδός zzaddedlater 1, 10000 Αθήνα" }, "cli_address", "a word added to the private list while the kit runs");
refuse(line({ name: { el: "Υποστήριξη 2", en: "Support 3" } }), "services", "digits differ in a name");
refuse(line({ name: { el: "Υ".repeat(81), en: "Support" } }), "services", "name over 80 characters");
refuse(line({ extra: 1 }), "services", "unknown key in a line");
refuse(line({ name: { el: "Σύνολο", en: "Sum" } }), "services", "a name equal to the total row");
refuse(line({ unit: "constructor" }), "services", "an inherited property as unit");
refuse(line({ cat: "toString" }), "services", "an inherited property as category");
refuse(line({ price: { toString: 1 } }), "services", "a price that is not a number or text");
refuse(line({ name: { el: "Έλεγχος ** εφαρμογών", en: "Testing ** applications" } }), "services", "Markdown marks in a name");
refuse(line({ name: { el: "Α &amp; Β", en: "A &amp; B" } }), "services", "an entity in a name");
refuse(line({ name: { el: "3η", en: "3rd" } }), "services", "an ordinal as name");
refuse(line({ qty: "1" }), "services", "one consulting hour");
refuse(line({ name: { el: "Υποστήριξη 9007199254740992", en: "Support 9007199254740993" } }), "services", "long digit runs that differ");
refuse(line({ name: { el: "Υπηρεσίες", en: "Service" } }), "services", "a name equal to the table head");
refuse(line({ price: "333,33" }), "services", "VAT not exact to the cent, keyed to services");
refuse({ services: svc(0, 40000, 10000) }, "services", "empty category in a final");
ok(!validate({ ...SAMPLE, services: svc(0, 40000, 10000), consult_hours: "" }, false).errors.length && validate({ ...SAMPLE, services: svc(0, 40000, 10000) }, false).warnings.some((w) => /κατηγορία/.test(w)), "empty category only warns in a draft");
refuse({ consult_hours: "30" }, "consult_hours", "2.3 hours differ from the Annex 4 hours");
refuse({ fee_net: "50000", services: undefined }, "services", "old fee key without services");
ok(!validate({ ...SAMPLE, fee_net: "50000", split_hosting: "20000" }, true).errors.length, "old keys equal to the sums are accepted");
refuse({ fee_net: "51000" }, "services", "old fee key not equal to the sum");
{
  const r = validate({ ...SAMPLE, consult_hours: "" }, true).v;
  ok(r.fee_net === 5000000 && r.split_hosting === 2000000 && r.split_security === 2000000 && r.split_consulting === 1000000 && r.consult_hours === 40, "fee, split and hours come from the services");
  ok(r.allowed_n.join() === "2,4,5,8,10", `allowed instalment counts ${r.allowed_n}`);
  const c = validateCatalog([{ name: { el: "Α", en: "A" }, cat: "hosting", unit: "month", price: "1250" }]);
  ok(!c.errors.length && c.items[0].price === "1.250,00", "catalog: a good row is kept with a formatted price");
  ok(validateCatalog([{ name: { el: "Α", en: "A" }, cat: "hosting", unit: "month", price: "1250" }, { name: { el: "Β", en: "" }, cat: "hosting", unit: "month", price: "1" }]).items.length === 0, "catalog: one bad row refuses the whole list");
  ok(validateCatalog(Array(51).fill({ name: { el: "Α", en: "A" }, cat: "hosting", unit: "month", price: "1" })).errors.length === 1, "catalog: at most 50 rows");
  ok(validateCatalog([{ name: { el: "Α", en: "A" }, cat: "hosting", unit: "month", price: "1", qty: "1" }]).errors.length === 1, "catalog: no quantity in the catalog");
  const t = fill(TPL("lump"), validate({ ...SAMPLE, mode: "lump", n_inst: undefined }, true).v);
  ok(t.includes("| Δοκιμή παρείσδυσης εξωτερική | Security Assessment | 2 φορές | 6.000,00 | 12.000,00 |") && t.includes("| External penetration test | Security assessment | 2 times | 6,000.00 | 12,000.00 |")
    && t.includes("| Αντίγραφα ασφαλείας εκτός έδρας | Hosting | 1 έτος |") && t.includes("| **Total** |  |  |  | **50,000.00** |"), "Annex 4 table in both languages");
  const once = fill(TPL("instalments"), validate({ ...SAMPLE, services: svc(20000, 20000, 10000) }, false).v);
  ok(once.includes("| Φιλοξενία | Hosting | 1 (εφάπαξ) | 20.000,00 | 20.000,00 |") && once.includes("| Hosting | Hosting | 1 (one-off) |"), "one-off quantity always shows the number");
}
refuse({ courts: { el: "Πρωτοδικείου Αθηνών", en: "Athens" } }, "courts", "courts two words");
refuse({ sla: "99" }, "sla", "SLA without decimal");
refuse({ hosted_systems: { el: "2 ιστότοποι", en: "3 websites" } }, "hosted_systems", "digits differ el/en");
refuse({ hosted_systems: { el: "ιστότοπος", en: "" } }, "hosted_systems", "pair half empty");
refuse({ cli_email: "" }, "cli_email", "missing field in final");
refuse({ contract_no: "" }, "contract_no", "missing contract number in final");
refuse({ start_date: "2027-02-30" }, "start_date", "impossible date");
refuse({ conf_years: "1" }, "conf_years", "1 year (Greek plural wording)");
refuse({ prov_trade: "ΑΚΜΗ ΠΛΗΡΟΦΟΡΙΚΗ" }, "prov_trade", "Greek letters in the trade name");
refuse({ bogus: "x" }, "bogus", "unknown field");
refuse({ cli_name: "Template Co" }, "cli_name", "checker leak word");
refuse({ support_hours: { el: "Δευτέρα–Παρασκευή, 09:00–17:00", en: "Monday–Friday, 17:00–09:00" } }, "support_hours", "numbers in a different order el/en");
refuse({ cli_name: "\u200b" }, "cli_name", "zero-width only");
refuse({ cli_name: "DEMO\u200b HOLDINGS" }, "cli_name", "zero-width inside");
refuse({ cli_address: "Οδός \u202eΑ 1" }, "cli_address", "direction override");
refuse({ courts: { el: "\u2060", en: "\u2060" } }, "courts", "invisible courts");
refuse({ cli_doy: "..." }, "cli_doy", "no letters or digits");
refuse({ hosted_systems: { el: "\u0662 ιστότοποι", en: "\u0663 websites" } }, "hosted_systems", "Arabic-Indic digits");
refuse({ cli_address: "Οδός １ Αθήνα" }, "cli_address", "fullwidth digit");
refuse({ cli_name: "\u3164" }, "cli_name", "Hangul filler only");
refuse({ courts: { el: "\u3164", en: "\u3164" } }, "courts", "Hangul filler courts");
refuse({ cli_name: "DEMO\u00adHOLDINGS" }, "cli_name", "soft hyphen");
refuse({ cli_address: "Οδός ［Α］ 1" }, "cli_address", "fullwidth brackets");
ok(!validate({ ...SAMPLE, cli_address: "Οδός\u00a0Δοκιμής 1, 10000 Αθήνα" }, true).errors.length, "no-break space is turned into a space");
ok(!validate({ ...SAMPLE, split_hosting: "", split_security: "", split_consulting: "" }, false).errors.length, "empty old split keys are ignored");
ok(afmOk("123456783") && !afmOk("123456780") && ibanOk("GR1601101250000000012300695"), "AFM and IBAN checks");
ok(JSON.stringify(addMonths({ y: 2027, mo: 1, d: 31 }, 1)) === JSON.stringify({ y: 2027, mo: 2, d: 28 }) &&
   JSON.stringify(addMonths({ y: 2028, mo: 1, d: 31 }, 1)) === JSON.stringify({ y: 2028, mo: 2, d: 29 }) &&
   JSON.stringify(addMonths({ y: 2027, mo: 11, d: 30 }, 3)) === JSON.stringify({ y: 2028, mo: 2, d: 29 }), "instalment dates clamp to month end, not chained");
{
  const r11 = validate({ ...SAMPLE, n_inst: "11", consult_hours: "40", services: [...svc(25000, 20000, 0), { name: { el: "Συμβουλευτική", en: "Consulting" }, cat: "consulting", unit: "hour", qty: "40", price: "250" }] }, true);
  ok(!r11.errors.length, `11 instalments sample validates: ${JSON.stringify(r11.errors.map((e) => e.key))}`);
  const t = fill(TPL("instalments"), r11.v);
  ok(t.includes("έντεκα (11) ισόποσες") && t.includes("Κατά τον 12ο μήνα δεν εκδίδεται τιμολόγιο.") && t.includes("No invoice is issued in the 12th month."), "5.3 wording for 11 instalments");
  const v2 = validate({ ...SAMPLE, n_inst: "4" }, true).v, t2 = fill(TPL("instalments"), v2);
  ok(t2.includes("Κατά τους μήνες 5–12 δεν εκδίδεται τιμολόγιο.") && t2.includes("No invoice is issued in months 5–12."), "5.3 wording for 4 instalments");
  // penetration test (2.2): named from the types of the contract's own lines, in a fixed order; no typed line, no 2.2 line
  const PT_A = "- Δοκιμή παρείσδυσης (penetration test): ", PT_B = "- Penetration test: ";
  const withTypes = (types) => [...SAMPLE.services.filter((l) => !l.pentest), ...types.map((t, i) => ({ name: { el: `Έλεγχος ασφάλειας ${i + 1}`, en: `Security test ${i + 1}` }, cat: "security", unit: "once", qty: "1", price: "6000", pentest: t }))];
  const line2 = (fn) => SAMPLE.services.map((l, i) => (i === 2 ? fn(l) : l));
  const tS = fill(TPL("instalments"), validate(SAMPLE, true).v);
  ok(tS.includes(`${PT_A}εξωτερική.\n`) && tS.includes(`${PT_B}external.\n`), "2.2 names the one penetration test type the lines carry");
  const r2 = validate({ ...SAMPLE, services: withTypes(["application", "external"]) }, true), t2t = fill(TPL("lump"), validate({ ...SAMPLE, mode: "lump", n_inst: undefined, services: withTypes(["application", "external"]) }, true).v);
  ok(!r2.errors.length && t2t.includes(`${PT_A}εξωτερική, εφαρμογής.\n`) && t2t.includes(`${PT_B}external, application.\n`), `two types, in the fixed order whatever the order of the lines ${JSON.stringify(r2.errors)}`);
  const t3t = fill(TPL("instalments"), validate({ ...SAMPLE, services: withTypes(["internal", "application", "external", "internal"]) }, true).v);
  ok(t3t.includes(`${PT_A}εξωτερική, εσωτερική, εφαρμογής.\n`) && t3t.includes(`${PT_B}external, internal, application.\n`), "three types, each named once");
  const r0 = validate({ ...SAMPLE, services: withTypes([]) }, true), t0t = fill(TPL("instalments"), r0.v);
  ok(!r0.errors.length && !t0t.includes("Δοκιμή παρείσδυσης (penetration test)") && !t0t.includes("Penetration test:"), `no typed line: the penetration test line is left out of 2.2 in both texts ${JSON.stringify(r0.errors)}`);
  // a bad type is refused for that reason: on a line with a neutral name, so no other penetration test rule can be the one that fires
  const typed = (ty, cat = "security") => validate({ ...SAMPLE, services: [...SAMPLE.services, { name: { el: "Έλεγχος δικτύου", en: "Network check" }, cat, unit: "once", qty: "1", price: "1000", pentest: ty }] }, true).errors;
  const saysType = (errs, re) => errs.some((e) => e.key === "services" && re.test(e.msg));
  ok(saysType(typed("wireless"), /μη έγκυρο είδος δοκιμής παρείσδυσης/), "an unknown penetration test type is refused as such");
  ok(saysType(typed("constructor"), /μη έγκυρο είδος δοκιμής παρείσδυσης/), "an inherited property as penetration test type is refused as such");
  ok(saysType(typed("external", "hosting"), /μόνο σε υπηρεσία της κατηγορίας/), "a penetration test type outside the security category is refused as such");
  ok(!typed("internal").length && !typed("").length && !typed(undefined).length, `a known type, or none, on that line is accepted ${JSON.stringify(typed("internal"))}`);
  // the type and the name of a line must not say two different things (2.2 follows the type, Annex 4 prints the name)
  const clash = (ty, name, final = true) => saysType(validate({ ...SAMPLE, services: line2((l) => ({ ...l, pentest: ty, ...(name ? { name } : {}) })) }, final).errors, /το όνομα λέει/);
  ok(clash("internal") && clash("application") && clash("internal", null, false) && !clash("external"), "a line typed as one penetration test type and named as another is refused, in a draft too");
  ok(!clash("application", { el: "Δοκιμή παρείσδυσης εξωτερικής εφαρμογής", en: "External application penetration test" }) && !clash("internal", { el: "Δοκιμή παρείσδυσης", en: "Penetration test" }), "a name that also says the line's own type, or no type, is accepted");
  ok(validateCatalog([{ name: { el: "Δοκιμή παρείσδυσης εξωτερική", en: "External penetration test" }, cat: "security", unit: "once", price: "6000", pentest: "internal" }]).errors.length === 1, "catalog: a row typed as one type and named as another is refused");
  const untyped = line2(({ pentest, ...l }) => l);
  refuse({ services: untyped }, "services", "a line named as a penetration test without a type, in a final");
  const ud = validate({ ...SAMPLE, services: untyped }, false);
  const udt = fill(TPL("instalments"), ud.v);
  ok(!ud.errors.length && ud.warnings.some((w) => /είδος της δοκιμής παρείσδυσης/.test(w)) && !udt.includes(PT_A) && !udt.includes(PT_B), "… which a draft only warns about, and leaves out of 2.2");
  refuse({ services: line2(({ pentest, ...l }) => ({ ...l, name: { el: "Έλεγχος εφαρμογής", en: "Application pen-test" } })) }, "services", "an untyped penetration test named only in English");
  const named = (el, en) => saysType(validate({ ...SAMPLE, services: line2(({ pentest, ...l }) => ({ ...l, name: { el, en } })) }, true).errors, /είδος της δοκιμής παρείσδυσης/);
  ok(named("Έλεγχος εφαρμογής", "Application pen test") && named("Έλεγχος εφαρμογής", "Application pentest") && named("Δοκιμή διείσδυσης", "Intrusion check") && named("ΔΟΚΙΜΗ ΠΑΡΕΙΣΔΥΣΗΣ", "Check"),
    "an untyped penetration test is recognised in its usual wordings (pen test, pentest, διείσδυσης, capitals)");
  ok(!named("Ανοιχτές δοκιμές", "Open testing") && !named("Αξιολόγηση ευπαθειών", "Vulnerability assessment"), "a security line that is not a penetration test needs no type");
  ok(named("Έλεγχος εφαρμογής", "Application pen\u2013test") && named("Έλεγχος εφαρμογής", "Application pen\u2011test") && named("Έλεγχος εφαρμογής", "Application pen \u2014 test"), "… and it is recognised with any kind of dash");
  // each language on its own: the right word in one name does not cover a wrong one in the other
  const twoNames = (el, en, final = true) => clash("external", { el, en }, final);
  ok(twoNames("Δοκιμή παρείσδυσης εξωτερική", "Internal penetration test") && twoNames("Δοκιμή παρείσδυσης εσωτερική", "External penetration test") && twoNames("Δοκιμή παρείσδυσης εξωτερική", "Internal penetration test", false)
    && !twoNames("Δοκιμή παρείσδυσης εξωτερική", "Penetration test") && !twoNames("Δοκιμή παρείσδυσης", "External penetration test"), "a type said rightly in one language and wrongly in the other is refused; a language that says no type is accepted");
  // a name that says the line's own type and another one is accepted, but the other type is pointed out when no line
  // of the contract carries it (2.2 would say less than the name)
  const two = { el: "Δοκιμή παρείσδυσης εσωτερική και εξωτερική", en: "Internal and external penetration test" };
  const alsoSaid = (r) => r.warnings.filter((w) => /το όνομα αναφέρει και/.test(w));
  const w1 = validate({ ...SAMPLE, services: line2((l) => ({ ...l, name: two })) }, true);
  const w2 = validate({ ...SAMPLE, services: [...line2((l) => ({ ...l, name: two })), { name: { el: "Δοκιμή παρείσδυσης εσωτερική", en: "Internal penetration test" }, cat: "security", unit: "once", qty: "1", price: "1000", pentest: "internal" }] }, true);
  const w3 = validate({ ...SAMPLE, services: line2((l) => ({ ...l, name: { el: l.name.el, en: "External and internal penetration test" } })) }, false);
  ok(!w1.errors.length && alsoSaid(w1).length === 1 && /«εσωτερική», ενώ η 2\.2 θα γράψει μόνο «εξωτερική»/.test(alsoSaid(w1)[0]) && alsoSaid(w3).length === 1, `a name that also says a type no line carries gives a warning, in a final and a draft, from either language ${JSON.stringify(w1.errors)}`);
  ok(!w2.errors.length && !alsoSaid(w2).length && !alsoSaid(validate(SAMPLE, true)).length, `… and none when a line of the contract carries that type, or the name says one type only ${JSON.stringify(w2.errors)}`);
  // the form shows, under the lines, the warnings its own filter lets through: each penetration test warning must pass
  // it, also on a line whose Greek name says nothing of the kind
  const shownLive = fs.readFileSync(path.join(KIT, "2_form", "index.html"), "utf8").match(/r\.warnings \|\| \[\]\)\.filter\(\(w\) => \/([^/]+)\/\.test\(w\)\)/);
  const w4 = validate({ ...SAMPLE, services: line2((l) => ({ ...l, name: { el: "Έλεγχος δικτύου", en: "External and internal network test" } })) }, false);
  const w5 = validate({ ...SAMPLE, services: [...SAMPLE.services, { name: { el: "Ανασκόπηση έκθεσης", en: "Review of the pen-test report" }, cat: "consulting", unit: "once", qty: "1", price: "500" }] }, false);
  const w6 = validate({ ...SAMPLE, services: line2(({ pentest, ...l }) => ({ ...l, name: { el: "Έλεγχος δικτύου", en: "Network pentest" } })) }, false);
  ok(shownLive && [alsoSaid(w4), w5.warnings.filter((w) => /το όνομα αναφέρει δοκιμή/.test(w)), w6.warnings.filter((w) => /ορίστε το είδος/.test(w))].every((ws) => ws.length === 1 && new RegExp(shownLive[1]).test(ws[0])),
    `each penetration test warning is one the form shows under the lines ${JSON.stringify([alsoSaid(w4).length, w5.warnings.length, w6.warnings.length])}`);
  // a line of another category may mention a penetration test (a review of its report): no type can be set there, so it
  // is accepted in a final too, with a warning that 2.2 will not name it
  const mention = validate({ ...SAMPLE, services: [...SAMPLE.services, { name: { el: "Ανασκόπηση έκθεσης δοκιμής παρείσδυσης", en: "Review of the penetration test report" }, cat: "consulting", unit: "once", qty: "1", price: "500" }] }, true);
  ok(!mention.errors.length && mention.warnings.some((w) => /το όνομα αναφέρει δοκιμή παρείσδυσης/.test(w)) && fill(TPL("instalments"), mention.v).includes(`${PT_A}εξωτερική.\n`),
    `a consulting line that mentions a penetration test is accepted in a final, with a warning ${JSON.stringify(mention.errors)}`);
  const old = validate({ ...SAMPLE, pentest: true, pentest_scope: { el: "εξωτερική / εσωτερική / εφαρμογής", en: "external / internal / application" } }, true);
  ok(!old.errors.length && old.warnings.some((w) => /παλιά μορφή σύμβασης: η δοκιμή παρείσδυσης/.test(w)) && fill(TPL("instalments"), old.v).includes(`${PT_A}εξωτερική.\n`), "the old typed penetration test fields are ignored with a warning: 2.2 follows the lines");
  const pc = validateCatalog([{ name: { el: "Δοκιμή παρείσδυσης εφαρμογής", en: "Application penetration test" }, cat: "security", unit: "once", price: "7000", pentest: "application" }, { name: { el: "Αξιολόγηση", en: "Assessment" }, cat: "security", unit: "year", price: "8000", pentest: "" }]);
  ok(!pc.errors.length && pc.items[0].pentest === "application" && !("pentest" in pc.items[1]), "catalog: a row keeps its penetration test type; an empty one is no type");
  ok(validateCatalog([{ name: { el: "Φιλοξενία", en: "Hosting" }, cat: "hosting", unit: "month", price: "100", pentest: "internal" }]).errors.length === 1, "catalog: a penetration test type outside the security category is refused");
  // signing date: the day the contract is handed over for signature; a day that has passed warns in a draft, is refused in a final
  const past = validate({ ...SAMPLE, sign_date: "2027-01-05" }, true, "2027-01-06");
  ok(past.errors.length === 1 && past.errors[0].key === "sign_date", `a signing date that has passed is refused in a final ${JSON.stringify(past.errors.map((e) => e.key))}`);
  const pastD = validate({ ...SAMPLE, sign_date: "2027-01-05" }, false, "2027-01-06");
  ok(!pastD.errors.length && pastD.warnings.some((w) => /^Ημερομηνία υπογραφής: η 05\.01\.2027 έχει περάσει/.test(w)), "… and only warned about in a draft");
  ok(!validate({ ...SAMPLE, sign_date: "2027-01-05" }, true, "2027-01-05").errors.length && !validate({ ...SAMPLE, sign_date: "2027-01-06" }, true, "2027-01-05").errors.length, "today and a later day are accepted as signing date");
  ok(validate({ ...SAMPLE, sign_date: "05.01.2027" }, true, "2027-01-06").errors.some((e) => e.key === "sign_date") && !validate({ ...SAMPLE, sign_date: "31.12.2026" }, true, "2026-12-31").errors.length, "a signing date typed as dd.mm.yyyy is compared the same way");
  ok(!validate({ ...SAMPLE, sign_date: "" }, false, "2027-01-06").warnings.some((w) => /υπογραφής/.test(w)), "no signing date, no warning about it");
  ok(/^\d{4}-\d{2}-\d{2}$/.test(localToday()) && !validate(SAMPLE, true).errors.length, "without a given day, today on this machine's clock is used");
  const v4 = validate({ ...SAMPLE, retest_count: "2", resp_high_fix: "2" }, true).v, t4 = fill(TPL("instalments"), v4);
  ok(t4.includes("δύο (2) επανέλεγχοι") && t4.includes("two (2) retests") && t4.includes("2 εργάσιμες ημέρες") && t4.includes("2 business days"), "plural forms");
}

async function serverTests() {
  // a stand-in for VIES on this machine: answers in the shape of the real REST API for two made-up numbers
  let stubCalls = 0;
  const stub = http.createServer((q, s) => {
    stubCalls++;
    let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => {
      const n = JSON.parse(b).vatNumber;
      s.writeHead(200, { "Content-Type": "application/json" });
      s.end(JSON.stringify(n === "111111114" ? { valid: true, name: "ΑΛΦΑ ΑΕ", address: "ΟΔΟΣ 1.5        10000 - ΑΘΗΝΑ" } : n === "222222228"
        ? { valid: true, name: "ΟΡΓΑΝΙΣΜΟΣ ΔΟΚΙΜΩΝ ΤΗΣ ΕΛΛΑΔΟΣ ΑΝΩΝΥΜΗ ΕΤΑΙΡΕΙΑ||ΟΔΕ", address: "ΛΕΩΦΟΡΟΣ ΔΟΚΙΜΗΣ 99        10000 - ΑΘΗΝΑ" }
        : { valid: false, name: "---", address: "---" }));
    });
  });
  await new Promise((r) => stub.listen(0, "127.0.0.1", r));
  let port = 18765 + Math.floor(Math.random() * 1000);
  const srv = mine(spawn(process.execPath, [path.join(KIT, "2_form", "server.js")], { env: { ...process.env, SAK_PORT: String(port), SAK_NO_OPEN: "1", SAK_PRINT_TOKEN: "1", SAK_PROVIDER_FILE: path.join(TMP, "prov", "provider.json"), SAK_CATALOG_FILE: path.join(TMP, "prov", "catalog.json"), SAK_TEMPLATE_FILE: path.join(TMP, "prov", "template.json"), SAK_VIES_URL: `http://127.0.0.1:${stub.address().port}/` } }));
  const token = await new Promise((resolve, reject) => {
    let out = ""; const t = setTimeout(() => reject(new Error("server did not start")), 20000);
    srv.stdout.on("data", (c) => {
      out += c;
      const m = out.match(/token ([0-9a-f]{48})/), p = out.match(/http:\/\/127\.0\.0\.1:(\d+)\//);
      if (m && p) { clearTimeout(t); port = Number(p[1]); resolve(m[1]); }   // the port the server really took
    });
  });
  const req = (method, p, { headers = {}, body } = {}) => new Promise((resolve) => {
    const r = http.request({ host: "127.0.0.1", port, method, path: p, timeout: 15000, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let d = ""; res.on("data", (c) => (d += c)); res.on("end", () => resolve({ code: res.statusCode, body: d }));
    });
    r.on("timeout", () => r.destroy(new Error("timeout")));
    r.on("error", (e) => resolve({ code: 0, body: JSON.stringify({ error: e.message }) }));
    if (body) r.write(body); r.end();
  });
  const good = { "X-Token": token, Origin: `http://127.0.0.1:${port}`, "Content-Type": "application/json" };
  const page = await req("GET", "/");
  ok(page.code === 200 && page.body.includes(token), "server: page carries the token");
  ok((await req("GET", "/api/fields")).code === 403, "server: GET without token refused");
  ok((await req("GET", "/api/fields", { headers: { "X-Token": token, Host: `evil.example:${port}` } })).code === 421, "server: foreign Host refused");
  ok((await req("POST", "/api/provider", { headers: { ...good, Origin: "http://evil.example" }, body: "{}" })).code === 403, "server: foreign Origin refused");
  ok((await req("POST", "/api/provider", { headers: { ...good, "Content-Type": "text/plain" }, body: "{}" })).code === 415, "server: non-JSON refused");
  ok((await req("POST", "/api/open", { headers: good, body: JSON.stringify({ folder: "../../" }) })).code === 400, "server: open with a path refused");
  ok((await req("GET", "/api/contracts/..%2F..%2Fetc/values", { headers: { "X-Token": token } })).code === 404, "server: values outside the list refused");
  const sv = await req("POST", "/api/provider", { headers: good, body: JSON.stringify({ prov_afm: "123456783", cli_name: "not kept" }) });
  const saved = JSON.parse(fs.readFileSync(path.join(TMP, "prov", "provider.json"), "utf8"));
  ok(sv.code === 200 && saved.prov_afm === "123456783" && !("cli_name" in saved), "server: provider save keeps only provider fields");
  // a damaged provider file: a message instead of a failed page; saving again keeps the last good backup
  {
    const PF = path.join(TMP, "prov", "provider.json"), gP = async () => { const r = await req("GET", "/api/provider", { headers: { "X-Token": token } }); return { code: r.code, ...JSON.parse(r.body) }; };
    await req("POST", "/api/provider", { headers: good, body: JSON.stringify({ prov_afm: "123456783" }) });   // the first good one becomes the .bak
    const pbak = fs.readFileSync(PF + ".bak", "utf8");
    fs.writeFileSync(PF, "{broken");
    const p1 = await gP();
    fs.writeFileSync(PF, "[1]");
    const p2 = await gP();
    ok(p1.code === 200 && /provider\.json\.bak/.test(p1.problem) && !("prov_afm" in p1) && p2.code === 200 && p2.problem, "server: a damaged provider file gives a message, not an error");
    const again = await req("POST", "/api/provider", { headers: good, body: JSON.stringify({ prov_afm: "123456783" }) });
    ok(again.code === 200 && fs.readFileSync(PF + ".bak", "utf8") === pbak && fs.readFileSync(PF + ".damaged", "utf8") === "[1]" && (await gP()).prov_afm === "123456783", "server: saving over a damaged provider file replaces it, keeps the last good backup and sets the damaged one aside");
    // a file edited by hand into a shape the form does not save (a pair where a text belongs, a text where the pair
    // belongs) is damaged too: a message naming the field, and the same care for the backup
    const odd1 = JSON.stringify({ prov_afm: "123456783", prov_trade: { el: "ACME", en: "ACME" } }), odd2 = JSON.stringify({ prov_rep_role: "Διαχειριστής" });
    fs.writeFileSync(PF, odd1);
    const p3 = await gP();
    fs.writeFileSync(PF, odd2);
    const p4 = await gP();
    ok(p3.code === 200 && /έχει λάθος στο πεδίο «/.test(p3.problem) && !("prov_afm" in p3) && !("prov_trade" in p3) && p4.code === 200 && /έχει λάθος στο πεδίο «/.test(p4.problem), `server: a provider file with a field in the wrong shape gives a message naming the field ${JSON.stringify([p3.problem, p4.problem]).slice(0, 200)}`);
    const full = { prov_afm: "123456783", prov_rep_role: { el: "Διαχειριστής", en: "Managing Partner", extra: "not kept" }, prov_trade: { el: "not", en: "kept" }, prov_doy: 5 };
    const third = await req("POST", "/api/provider", { headers: good, body: JSON.stringify(full) }), kept = JSON.parse(fs.readFileSync(PF, "utf8"));
    ok(third.code === 200 && fs.readFileSync(PF + ".bak", "utf8") === pbak && fs.readFileSync(PF + ".damaged", "utf8") === odd2 && JSON.stringify(kept) === JSON.stringify({ prov_afm: "123456783", prov_rep_role: { el: "Διαχειριστής", en: "Managing Partner" } }) && !(await gP()).problem,
      `server: a save keeps each provider field only in its own shape, and the wrongly shaped file never becomes the backup ${JSON.stringify(kept)}`);
    await req("POST", "/api/provider", { headers: good, body: JSON.stringify({ prov_afm: "123456783" }) });   // as the tests below expect it
  }
  // catalog: empty at first, a good list is saved privately, a bad one refused whole, a damaged file gives a message
  const CAT = path.join(TMP, "prov", "catalog.json");
  const c0 = JSON.parse((await req("GET", "/api/catalog", { headers: { "X-Token": token } })).body);
  ok(Array.isArray(c0.items) && !c0.items.length && c0.units.month.max === 12 && c0.cats.hosting && Object.keys(c0.pentests).join() === "external,internal,application", "server: empty catalog with units, categories and penetration test types");
  ok((await req("GET", "/api/catalog")).code === 403, "server: catalog without token refused");
  ok((await req("POST", "/api/catalog", { headers: { ...good, Origin: "http://evil.example" }, body: "{}" })).code === 403, "server: catalog from a foreign Origin refused");
  const items = SAMPLE.services.map(({ name, cat, unit, price, pentest }) => ({ name, cat, unit, price, ...(pentest ? { pentest } : {}) }));
  const cs = await req("POST", "/api/catalog", { headers: good, body: JSON.stringify({ items }) });
  ok(cs.code === 200 && JSON.parse(cs.body).saved === 5 && JSON.parse(cs.body).items[0].price === "1.250,00" && mode600(CAT), "server: catalog saved, file mode 600");
  const cb = await req("POST", "/api/catalog", { headers: good, body: JSON.stringify({ items: [...items, { name: { el: "Χ [1]", en: "X 1" }, cat: "hosting", unit: "month", price: "1" }] }) });
  ok(cb.code === 400 && JSON.parse(fs.readFileSync(CAT, "utf8")).items.length === 5, "server: a bad row refuses the whole catalog, the saved one stays");
  const c1 = JSON.parse((await req("GET", "/api/catalog", { headers: { "X-Token": token } })).body);
  ok(c1.items.length === 5 && c1.items[0].price === "1.250,00" && !c1.problem, "server: catalog read back");
  ok(c1.items[2].pentest === "external" && !("pentest" in c1.items[3]) && JSON.parse(fs.readFileSync(CAT, "utf8")).items[2].pentest === "external", "server: a catalog row keeps its penetration test type on disk and on read");
  const cpt = await req("POST", "/api/catalog", { headers: good, body: JSON.stringify({ items: [{ ...items[0], pentest: "external" }] }) });
  ok(cpt.code === 400 && JSON.parse(fs.readFileSync(CAT, "utf8")).items.length === 5, "server: a penetration test type on a hosting row refuses the catalog");
  await req("POST", "/api/catalog", { headers: good, body: JSON.stringify({ items }) });   // a second save: the first good list becomes the .bak
  fs.writeFileSync(CAT, "{not json");
  const c2 = await req("GET", "/api/catalog", { headers: { "X-Token": token } });
  ok(c2.code === 200 && JSON.parse(c2.body).problem && !JSON.parse(c2.body).items.length, "server: damaged catalog gives a message, not an error");
  fs.writeFileSync(CAT, JSON.stringify({ items: [{ name: { el: "Α", en: "A" }, cat: "hosting", unit: "month", price: { toString: 1 } }] }));
  const c3 = await req("GET", "/api/catalog", { headers: { "X-Token": token } });
  ok(c3.code === 200 && JSON.parse(c3.body).problem, "server: a catalog with a malformed value gives a message, not an error");
  const goodBak = fs.readFileSync(CAT + ".bak", "utf8");
  ok((await req("POST", "/api/catalog", { headers: good, body: JSON.stringify({ items }) })).code === 200 && fs.readFileSync(CAT + ".bak", "utf8") === goodBak && fs.existsSync(CAT + ".damaged"), "server: saving over a damaged catalog keeps the last good backup");
  ok(JSON.parse((await req("POST", "/api/check", { headers: good, body: JSON.stringify({ values: { services: "x" } }) })).body).ok === false, "server: live check with services that are not a list");
  const ck = JSON.parse((await req("POST", "/api/check", { headers: good, body: JSON.stringify({ values: { services: SAMPLE.services, vat_rate: "24" } }) })).body);
  ok(ck.ok && ck.net === "50.000,00" && ck.vat === "12.000,00" && ck.total === "62.000,00" && ck.split.consulting === "10.000,00" && ck.lines[0] === "15.000,00" && ck.allowed_n.join() === "2,4,5,8,10", `server: live sums ${JSON.stringify(ck)}`);
  const ckn = JSON.parse((await req("POST", "/api/check", { headers: good, body: JSON.stringify({ values: { services: SAMPLE.services.map(({ pentest, ...l }) => l), vat_rate: "24" } }) })).body);
  ok(ck.pentest === "εξωτερική" && ckn.pentest === "" && ckn.warnings.some((w) => /είδος της δοκιμής παρείσδυσης/.test(w)), "server: the live check says what 2.2 will name, and warns about an untyped penetration test line");
  const ck2 = JSON.parse((await req("POST", "/api/check", { headers: good, body: JSON.stringify({ values: { services: svc(0, 0, "333,33"), vat_rate: "24" } }) })).body);
  ok(!ck2.ok && ck2.errors.some((m) => /ΦΠΑ/.test(m)), "server: live check names the VAT problem");
  // template: none at first; saved in the form's shape, privately; refused whole; a damaged file gives a message
  const TF = path.join(TMP, "prov", "template.json"), gT = async () => JSON.parse((await req("GET", "/api/template", { headers: { "X-Token": token } })).body);
  const t0 = await gT();
  ok(t0.values === null && !t0.problem && t0.keys.includes("res_vcpu") && !t0.keys.includes("cli_name"), "server: no template at first, keys listed");
  // a new installation has no saved template: the form shows the kit's indicative values, and a final waits for a saved one
  const noTpl = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: SAMPLE, final: true }) })).body);
  ok(t0.missing === true && !noTpl.ok && /Δεν υπάρχει ακόμα αποθηκευμένο πρότυπο/.test(noTpl.errors[0].msg) && !fs.existsSync(TF), `server: a final is refused until a template has been saved once ${JSON.stringify(noTpl.errors || "")}`);
  const tv = { res_vcpu: "8", data_location: { el: "κέντρο δεδομένων εντός της ΕΕ", en: "data centre within the EU" }, services: SAMPLE.services };
  const ts = await req("POST", "/api/template", { headers: good, body: JSON.stringify({ values: tv }) });
  const tsaved = JSON.parse(fs.readFileSync(TF, "utf8"));
  ok(ts.code === 200 && tsaved.example === false && tsaved.values.services[0].price === "1.250,00" && mode600(TF), "server: template saved, 600, not an example");
  ok((await req("POST", "/api/template", { headers: good, body: JSON.stringify({ values: { ...tv, cli_name: "ΔΟΚΙΜΗ ΑΕ" } }) })).code === 400 && !("cli_name" in JSON.parse(fs.readFileSync(TF, "utf8")).values), "server: a template with a client field is refused whole");
  ok((await req("POST", "/api/template", { headers: { ...good, Origin: "http://evil.example" }, body: "{}" })).code === 403, "server: template from a foreign Origin refused");
  const t1 = await gT();
  ok(t1.values.res_vcpu === "8" && t1.values.services.length === 5 && !t1.example, "server: template read back");
  await req("POST", "/api/template", { headers: good, body: JSON.stringify({ values: tv }) });   // the first good one becomes the .bak
  fs.writeFileSync(TF, "{broken");
  const t2 = await gT();
  ok(t2.values === null && t2.problem, "server: damaged template gives a message, not an error");
  const tbak = fs.readFileSync(TF + ".bak", "utf8");
  const tsv = await req("POST", "/api/template", { headers: good, body: JSON.stringify({ values: tv }) });
  ok(tsv.code === 200 && JSON.parse(tsv.body).ok && JSON.parse(fs.readFileSync(TF, "utf8")).values.res_vcpu === "8" && fs.readFileSync(TF + ".bak", "utf8") === tbak && fs.readFileSync(TF + ".damaged", "utf8") === "{broken",
    "server: saving over a damaged template replaces it, keeps the last good backup and sets the damaged one aside");
  // the example template blocks a final until it is saved once
  fs.writeFileSync(TF, JSON.stringify({ values: tv, example: true }));
  const ex = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: SAMPLE, final: true }) })).body);
  ok(!ex.ok && /ενδεικτικές τιμές/.test(ex.errors[0].msg) && (await gT()).example === true, "server: a final is refused while the template is the example");
  fs.writeFileSync(TF, JSON.stringify({ values: { ...tv, res_vcpu: "abc" }, example: true }));
  const ex2 = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: SAMPLE, final: true }) })).body);
  ok(!ex2.ok && /ενδεικτικές τιμές/.test(ex2.errors[0].msg), "server: a damaged example template still blocks a final");
  fs.writeFileSync(TF, "{broken");
  const ex3 = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: SAMPLE, final: true }) })).body);
  ok(!ex3.ok && /δεν διαβάζεται/.test(ex3.errors[0].msg), "server: an unreadable template blocks a final");
  await req("POST", "/api/template", { headers: good, body: JSON.stringify({ values: tv }) });
  // next contract number: per year, after the highest used, unreadable files skipped; a number of another client is refused in a final
  const fake = (name, vals) => { const d = path.join(process.env.SAK_CONTRACTS, name, "_internal"); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "values.json"), typeof vals === "string" ? vals : JSON.stringify(vals)); };
  const sug = async (y) => JSON.parse((await req("GET", `/api/suggest?year=${y}`, { headers: { "X-Token": token } })).body).contract_no;
  ok(await sug("2027") === "2027-001", "server: first number of a year");
  fake("2026-12-01_a", { contract_no: "2027-007", cli_afm: "987654324" });
  fake("2026-12-02_b", { contract_no: "2026-003", cli_afm: "987654324" });
  fake("2026-12-03_c", { contract_no: "Α-12" });
  fake("2026-12-04_d", "{not json");
  ok(await sug("2027") === "2027-008" && await sug("2026") === "2026-004" && await sug("2028") === "2028-001", "server: next number after the highest of that year, others ignored");
  ok((await req("GET", "/api/suggest?year=x", { headers: { "X-Token": token } })).code === 400, "server: suggest refuses a bad year");
  const cl = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, contract_no: "2027-007", cli_afm: "123456783" }, final: true }) })).body);
  ok(!cl.ok && cl.errors[0].key === "contract_no" && /άλλον πελάτη/.test(cl.errors[0].msg), "server: a final with a number used for another client is refused");
  fake("2026-12-05_e", { contract_no: "2027-00  9", cli_afm: "987654324" });
  const cl2 = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, contract_no: "2027-00 9", cli_afm: "123456783" }, final: true }) })).body);
  ok(!cl2.ok && cl2.errors[0].key === "contract_no", "server: numbers that print the same (spaces) clash");
  fake("2026-12-06_f", { contract_no: "2027-020" });
  const cl3r = await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, contract_no: "2027-020", cli_afm: "1" }, final: true }) }), cl3 = JSON.parse(cl3r.body);
  ok(cl3r.code === 200 && Array.isArray(cl3.errors) && cl3.errors.some((e) => /ΑΦΜ/.test(e.msg) || /ΑΦΜ/.test(e.detail || "")) && !cl3.errors.some((e) => e.key === "contract_no") && (cl3.warnings || []).some((w) => /χωρίς ΑΦΜ/.test(w)),
    `server: a number used by a contract without ΑΦΜ is only warned ${cl3r.body.slice(0, 300)}`);
  ok((cl3.warnings || []).some((w) => /δεν καλύπτει έναν φάκελο σύμβασης που δεν διαβάζεται \(2026-12-04_d\)/.test(w)), "server: a contract folder that cannot be read is named: the number check does not cover it");
  // … also a folder whose record is missing, and one whose record cannot be reached (no permission): its number is not
  // known, so it is not a clash, and the folder is named
  fs.mkdirSync(path.join(process.env.SAK_CONTRACTS, "2026-12-08_h"));
  {
    const cl4 = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, contract_no: "2027-030", cli_afm: "1" }, final: true }) })).body);
    const listed = JSON.parse((await req("GET", "/api/contracts", { headers: { "X-Token": token } })).body);
    ok(!cl4.errors.some((e) => e.key === "contract_no") && (cl4.warnings || []).some((w) => /δεν καλύπτει 2 φακέλους συμβάσεων που δεν διαβάζονται \(2026-12-08_h, 2026-12-04_d\)/.test(w)) && !listed.includes("2026-12-08_h"),
      `server: a contract folder without a record is named as not covered ${JSON.stringify(cl4.warnings || []).slice(0, 300)}`);
  }
  if (CAN.seal) {
    fake("2026-12-09_i", { contract_no: "2027-030", cli_afm: "987654324" });
    fs.chmodSync(path.join(process.env.SAK_CONTRACTS, "2026-12-09_i", "_internal"), 0o000);
    const cl4 = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, contract_no: "2027-030", cli_afm: "1" }, final: true }) })).body);
    const listed = JSON.parse((await req("GET", "/api/contracts", { headers: { "X-Token": token } })).body);
    fs.chmodSync(path.join(process.env.SAK_CONTRACTS, "2026-12-09_i", "_internal"), 0o700);
    ok(!cl4.errors.some((e) => e.key === "contract_no") && (cl4.warnings || []).some((w) => /δεν καλύπτει 3 φακέλους συμβάσεων που δεν διαβάζονται \(2026-12-09_i, 2026-12-08_h, 2026-12-04_d\)/.test(w)) && !listed.includes("2026-12-09_i"),
      `server: a contract folder with a record that cannot be reached is named as not covered ${JSON.stringify(cl4.warnings || []).slice(0, 300)}`);
  } else skip(NO.seal, "server: a contract folder with a record that cannot be reached is named as not covered");
  for (const n of ["2026-12-08_h", "2026-12-09_i"]) fs.rmSync(path.join(process.env.SAK_CONTRACTS, n), { recursive: true, force: true });
  fake("2026-12-07_g", { contract_no: "2027-0000000000000099", cli_afm: "987654324" });
  ok(await sug("2027") === "2027-021", "server: very long numbers are not part of the sequence");
  for (const n of ["2026-12-01_a", "2026-12-02_b", "2026-12-03_c", "2026-12-04_d", "2026-12-05_e", "2026-12-06_f", "2026-12-07_g"]) fs.rmSync(path.join(process.env.SAK_CONTRACTS, n), { recursive: true, force: true });
  const bad = await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, cli_afm: "1" }, final: true }) });
  ok(bad.code === 200 && JSON.parse(bad.body).ok === false, "server: make refuses bad values");
  const stale = JSON.parse((await req("POST", "/api/make", { headers: good, body: JSON.stringify({ values: { ...SAMPLE, sign_date: "2020-01-01" }, final: true }) })).body);
  ok(!stale.ok && stale.errors.some((e) => e.key === "sign_date") && !fs.readdirSync(process.env.SAK_CONTRACTS).some((n) => n.startsWith("2020-")), "server: a final with a signing date that has passed is refused, nothing is written");
  ok(JSON.parse(fs.readFileSync(TF, "utf8")).values.services[2].pentest === "external", "server: a saved template keeps the penetration test type of its lines");
  const lk = (afm) => req("GET", `/api/lookup?afm=${encodeURIComponent(afm)}`, { headers: { "X-Token": token } }).then((r) => JSON.parse(r.body));
  const org = await lk("222222228");
  ok(org.ok && org.name === "ΟΡΓΑΝΙΣΜΟΣ ΔΟΚΙΜΩΝ ΤΗΣ ΕΛΛΑΔΟΣ ΑΝΩΝΥΜΗ ΕΤΑΙΡΕΙΑ" && org.address === "ΛΕΩΦΟΡΟΣ ΔΟΚΙΜΗΣ 99, 10000 ΑΘΗΝΑ", `VIES lookup fills name and address: ${JSON.stringify(org)}`);
  ok(!validate({ ...SAMPLE, cli_name: org.name, cli_address: org.address }, true).errors.length, "the VIES answer passes the form checks as is");
  ok((await lk("EL 222222228")).ok, "VIES lookup accepts the EL prefix and spaces");
  ok(!(await lk("123456783")).ok, "VIES lookup reports a number VIES does not know");
  ok(!(await lk("111111114")).ok, "VIES lookup refuses an answer that would fail the contract checks");
  const calls = stubCalls;
  ok(!(await lk("123456789")).ok && stubCalls === calls, "VIES lookup refuses a bad check digit without asking VIES");
  ok((await req("GET", "/api/lookup?afm=222222228")).code === 403, "VIES lookup needs the token");
  const info = JSON.parse((await req("GET", "/api/info", { headers: { "X-Token": token } })).body);
  ok(info.contracts && info.provider.endsWith("provider.json") && info.demo === false && !("demo_client" in info), "info shows where files go, and that this is not the demo");
  ok(await gone(srv, port), "server: the form the tests started is stopped");
  stub.close();
  const { cleanVies } = require(path.join(BUILD, "vies.js"));
  ok(JSON.stringify(cleanVies({ name: "---", address: "---" })) === JSON.stringify({ name: "", address: "" }) &&
     cleanVies({ name: "X", address: "ΜΟΝΟ ΜΙΑ ΓΡΑΜΜΗ 5" }).address === "ΜΟΝΟ ΜΙΑ ΓΡΑΜΜΗ 5" &&
     cleanVies({ name: "«ΑΛΦΑ» ΑΕ||ΑΛΦΑ", address: "" }).name === "ΑΛΦΑ ΑΕ", "VIES text cleaning");
}

function builderVerifyTests() {
  const env = { ...process.env, NODE_PATH: paths.libDirs().join(path.delimiter) };
  const { v } = validate(SAMPLE, true);
  const good = fill(TPL("instalments"), v);
  const runB = (src, name) => {
    const d = fs.mkdtempSync(path.join(TMP, "b-")), f = path.join(d, "src.md");
    fs.writeFileSync(f, src);
    try { execFileSync(process.execPath, [path.join(BUILD, "build_contract.js"), f, d], { env, stdio: "pipe" }); return d; }
    catch (e) { lastErr = String(e.stderr || ""); return null; }
  };
  let lastErr = "";
  const refusedFor = (src, re, name) => { const r = runB(src, name); ok(r === null && re.test(lastErr), `builder refuses ${name} for the right reason${r === null ? ": " + lastErr.trim().split("\n").pop() : " (built)"}`); };
  refusedFor(good.replace(/31\.01\.2027/g, "31.02.2027"), /not a real date/, "an impossible start date");
  refusedFor(good.replace(/31\.01\.2027/g, "31.01.0000"), /not a real date/, "year 0000");
  refusedFor(good.replace("| 3η | 31.03.2027 |", "| 3η | 30.03.2027 |").replace("| 3rd | 31.03.2027 |", "| 3rd | 30.03.2027 |"), /invoice date/, "an invoice date (both languages) that does not follow from 6.1");
  refusedFor(good.replace(/31\.01\.2027/g, "31.1.2027"), /6\.1 start date must be dd\.mm\.yyyy/, "a start date not in dd.mm.yyyy");
  refusedFor(good.replace("εταιρικός ιστότοπος", "\u0662 εταιρικός ιστότοπος").replace("corporate website", "\u0663 corporate website"), /digits other than 0-9/, "digits other than 0-9");
  // the Provider's trade name and registered name: the same in both texts, nothing in between, a placeholder in both or in neither
  const PB = "the limited partnership ACME IT SERVICES L.P. ΑΚΜΗ ΠΛΗΡΟΦΟΡΙΚΗ ΕΕ, with";
  ok(good.includes(PB) && good.includes("«ACME IT SERVICES L.P.» ΑΚΜΗ ΠΛΗΡΟΦΟΡΙΚΗ ΕΕ, με έδρα"), "the sample names the Provider by trade name and registered name in both texts");
  refusedFor(good.replace(PB, PB.replace("L.P. ΑΚΜΗ", "L.P. OTHERCO ΑΚΜΗ")), /Provider name differs/, "extra text between the Provider's two names in Part B");
  refusedFor(good.replace(PB, PB.replace("ΑΚΜΗ ΠΛΗΡΟΦΟΡΙΚΗ ΕΕ", "ΑΛΛΗ ΕΠΩΝΥΜΙΑ ΕΕ")), /Provider name differs/, "a registered name of the Provider that differs between the texts");
  refusedFor(good.replace(PB, PB.replace("ACME IT SERVICES L.P.", "ACME IT SERVICE L.P.")), /Provider name differs/, "a trade name of the Provider that differs between the texts");
  // (a name left open in one text only is already refused by the count of open fields; here each text leaves a different name open)
  refusedFor(good.replace("«ACME IT SERVICES L.P.» ΑΚΜΗ", "«\\[επωνυμία\\]» ΑΚΜΗ").replace(PB, PB.replace("ΑΚΜΗ ΠΛΗΡΟΦΟΡΙΚΗ ΕΕ", "\\[Greek name as registered with GEMI\\]")), /Provider name differs/, "the trade name left open in the Greek text and the registered name in the English one");
  // Annex 4: a line amount, a category sum, a total and a language mismatch are refused by the builder
  refusedFor(good.replace("| 40 ώρες | 250,00 | 10.000,00 |", "| 40 ώρες | 250,00 | 10.400,00 |").replace("| 40 hours | 250.00 | 10,000.00 |", "| 40 hours | 250.00 | 10,400.00 |"), /Annex 4 \(Part A\) line 5/, "an Annex 4 amount that is not quantity × price");
  refusedFor(good.replace("| Αξιολόγηση ευπαθειών | Security Assessment |", "| Αξιολόγηση ευπαθειών | Hosting |"), /Annex 4 \(Part A\): the Hosting lines add up/, "an Annex 4 line moved to another category");
  refusedFor(good.replace("| **Σύνολο** |  |  |  | **50.000,00** |", "| **Σύνολο** |  |  |  | **51.000,00** |").replace("| **Total** |  |  |  | **50,000.00** |", "| **Total** |  |  |  | **51,000.00** |"), /Annex 4 \(Part A\): the lines do not add up/, "a wrong Annex 4 total");
  refusedFor(good.replace("| Vulnerability assessment | Security assessment | 1 year |", "| Vulnerability assessment | Security assessment | 1 month |"), /Annex 4: the Greek and English lines differ/, "Annex 4 lines that differ between the languages");
  refusedFor(good.replace("| Αξιολόγηση ευπαθειών | Security Assessment | 1 έτος |", "| Αξιολόγηση ευπαθειών | Security Assessment | 1 εβδομάδα |"), /quantity "1 εβδομάδα" is not a number and a known unit/, "an unknown unit in Annex 4");
  refusedFor(good.replace("| 12 μήνες | 1.250,00 | 15.000,00 |", "| 150 μήνες | 100,00 | 15.000,00 |").replace("| 12 months | 1,250.00 | 15,000.00 |", "| 150 months | 100.00 | 15,000.00 |"), /quantity 150 outside 1–12 for month/, "more months than the term in Annex 4");
  refusedFor(good.replace("| Τιμή μονάδας (€) | Ποσό (€) |", "| Ποσό (€) | Τιμή μονάδας (€) |").replace("| Unit price (€) | Amount (€) |", "| Amount (€) | Unit price (€) |"), /the table head is not/, "swapped Annex 4 column heads");
  const d = runB(good, "good");
  ok(d !== null, "builder accepts the sample");
  if (!d) return;
  const src = path.join(d, "src.md");
  // exit 0 = accepted; a refusal must be exit 1 with the expected PROBLEM line, never a crash
  const ver = (app) => { try { execFileSync(PY.cmd, [...PY.args, path.join(BUILD, "verify.py"), src, path.join(d, "services-agreement-el.docx"), path.join(d, "services-agreement-en.docx"), app], { stdio: "pipe" }); return { code: 0, out: "" }; }
    catch (e) { return { code: e.status, out: String(e.stdout || "") + String(e.stderr || "") }; } };
  const refusedV = (app, re, name) => { const r = ver(app); ok(r.code === 1 && re.test(r.out) && !/Traceback/.test(r.out), `verify refuses ${name} (exit ${r.code})`); };
  ok(ver(path.join(d, "approval-sheet-internal.docx")).code === 0, "verify accepts the sample");
  {
    // the private word list: a hit is reported by its line in the list and the word is never printed; an entry under
    // 4 characters ("it" is in the text many times) and a comment are ignored; a list that cannot be read is a refusal
    const words = path.join(d, "words.txt");
    fs.writeFileSync(words, "# comment\nit\nholdings\n");
    const verW = (file, source = src) => { try { execFileSync(PY.cmd, [...PY.args, path.join(BUILD, "verify.py"), source, path.join(d, "services-agreement-el.docx"), path.join(d, "services-agreement-en.docx"), path.join(d, "approval-sheet-internal.docx"), `--leak-words=${file}`], { stdio: "pipe" }); return { code: 0, out: "" }; }
      catch (e) { return { code: e.status, out: String(e.stdout || "") + String(e.stderr || "") }; } };
    const w = verW(words);
    ok(w.code === 1 && /a word of the private list \(line 3\)/.test(w.out) && !/holdings/i.test(w.out) && !/\(line [12]\)/.test(w.out) && !/Traceback/.test(w.out), `verify refuses a word of the private list, without printing it (exit ${w.code})`);
    const none = verW(path.join(d, "no-such-list.txt"));
    ok(none.code === 1 && /--leak-words: the file cannot be read/.test(none.out) && !/Traceback/.test(none.out), "verify refuses a private word list that cannot be read");
    fs.writeFileSync(words, "# comment\nit\nzz-not-in-any-contract\n");
    ok(verW(words).code === 0, "verify accepts the sample with a private list that has no hit");
    fs.writeFileSync(words, "# comment\nit\nho\u0301ldings\n");
    const acc = verW(words);
    ok(acc.code === 1 && /a word of the private list \(line 3\)/.test(acc.out) && !/holdings/i.test(acc.out), "verify finds a private word whatever its accents or capitals");
    fs.writeFileSync(words, "kit:holdings\n");
    ok(verW(words).code === 0, "verify leaves the lines kept for the kit's privacy test (kit:) alone");
    // the source changed after the build: the report of the sentence that is now missing must not print the private word in it
    const before = fs.readFileSync(src, "utf8"), src2 = path.join(d, "src-changed.md");
    fs.writeFileSync(src2, before.replace("της εταιρείας «DEMO HOLDINGS S.A.», με έδρα", "της εταιρείας «DEMO HOLDINGS S.A.», με παλιά έδρα"));
    fs.writeFileSync(words, "holdings\n");
    const wm = verW(words, src2);
    ok(fs.readFileSync(src2, "utf8") !== before && wm.code === 1 && /missing or out of order: [1-9]/.test(wm.out) && /MISSING: \(text withheld/.test(wm.out) && !/holdings/i.test(wm.out) && !/Traceback/.test(wm.out),
      `verify never prints a private word, also when it quotes a sentence that is missing (exit ${wm.code})`);
    // … nor in the messages it stops with before the checks begin (a section heading it does not expect)
    const src3 = path.join(d, "src-heading.md");
    fs.writeFileSync(src3, before.replace("## Notes before signing", "## Notes of DEMO HOLDINGS before signing"));
    const wh = verW(words, src3);
    ok(wh.code === 1 && /unexpected sections in the export: \(text withheld/.test(wh.out) && !/holdings/i.test(wh.out) && !/Traceback/.test(wh.out), `verify never prints a private word in an early refusal (exit ${wh.code})`);
    fs.writeFileSync(words, "zz-not-in-any-contract\n");
    ok(/unexpected sections in the export: \[.*HOLDINGS/.test(verW(words, src3).out), "… and prints the heading when it holds no private word");
    // files that are missing or are not Word files, and errors the program did not foresee: refused in its own
    // words, with no path, no file text and no trace that could quote either
    fs.writeFileSync(words, "holdings\n");
    const verAll = (...files) => { try { execFileSync(PY.cmd, [...PY.args, path.join(BUILD, "verify.py"), ...files, `--leak-words=${words}`], { stdio: "pipe" }); return { code: 0, out: "" }; }
      catch (e) { return { code: e.status, out: String(e.stdout || "") + String(e.stderr || "") }; } };
    const docs = ["services-agreement-el.docx", "services-agreement-en.docx", "approval-sheet-internal.docx"].map((n) => path.join(d, n));
    const quiet = (r) => r.code === 1 && !/holdings/i.test(r.out) && !/File "|^\s+at |Error:/m.test(r.out);
    const noFile = verAll(path.join(d, "no-such-holdings-export.md"), ...docs);
    const notWord = path.join(d, "holdings-not-a-word-file.docx"), odd = path.join(d, "holdings-odd.docx"), oddPart = path.join(d, "holdings-part.xml");
    fs.writeFileSync(notWord, "the holdings file is not a zip");
    fs.writeFileSync(oddPart, "<a>holdings</a>");
    execFileSync(PY.cmd, [...PY.args, "-c", "import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],'w'); z.write(sys.argv[2],'holdings-part.xml'); z.close()", odd, oddPart]);
    const bad1 = verAll(src, notWord, docs[1], docs[2]), bad2 = verAll(src, docs[0], docs[1], path.join(d, "no-such-holdings.docx")), bad3 = verAll(src, docs[0], docs[1], odd);
    ok(quiet(noFile) && /the export cannot be read \(FileNotFoundError\)/.test(noFile.out) && quiet(bad1) && /a Word file cannot be opened \(BadZipFile\)/.test(bad1.out) && quiet(bad2) && /a Word file cannot be opened \(FileNotFoundError\)/.test(bad2.out),
      `verify refuses a missing export and a file that is not a Word file in its own words, without their names (exit ${noFile.code}, ${bad1.code}, ${bad2.code})`);
    ok(quiet(bad3) && (/Traceback withheld: \w+ at verify\.py line \d+/.test(bad3.out) || /PROBLEM|MISSING/.test(bad3.out)), `verify never prints the text of an error it did not foresee (exit ${bad3.code}): ${bad3.out.split("\n").filter((l) => /Traceback/.test(l)).join(" | ").slice(0, 120)}`);
    // one way of folding for the private words, under one name: a second fold() would change what the messages are compared with
    const vsrc = fs.readFileSync(path.join(BUILD, "verify.py"), "utf8");
    const mark = vsrc.indexOf("sys.excepthook = unexpected"), after = vsrc.slice(mark);
    ok(mark > 0 && (vsrc.match(/^\s*def fold\(/gm) || []).length === 1 && !/^\s*(fold|printable|stop|PRIVATE)\s*=/m.test(after) && vsrc.indexOf("def stop(") > 0 && vsrc.indexOf("def stop(") < mark && mark < vsrc.indexOf("open(src") && (after.match(/sys\.exit\(/g) || []).length === 1,
      "verify: one fold(), the private words read before the export, and every early refusal through the helper that withholds them");
  }
  // mutate the approval sheet: total of the split table, and a split row removed
  const mutate = (name, fn) => {
    const out = path.join(d, `${name}.docx`), py = `import sys,zipfile,re
src,dst=sys.argv[1:3]; zi=zipfile.ZipFile(src); zo=zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED)
for it in zi.infolist():
    b=zi.read(it.filename)
    if it.filename=="word/document.xml":
        x=b.decode(); ${fn}; b=x.encode()
    zo.writestr(it,b)
zo.close()`;
    execFileSync(PY.cmd, [...PY.args, "-c", py, path.join(d, "approval-sheet-internal.docx"), out]);
    return out;
  };
  const tot = mutate("tot", `i=x.find(">Σύνολο<", x.find("Κατανομή αμοιβής")); j=x.find(">50.000,00<", i); x=x[:j]+">60.000,00<"+x[j+11:]`);
  refusedV(tot, /PROBLEM: approval sheet: split total row/, "a wrong split total on the approval sheet");
  const gone = mutate("gone", `a=x.find("Αξιολόγηση ασφάλειας", x.find("Κατανομή αμοιβής")); s0=x.rfind("<w:tr>",0,a); s0=s0 if s0>=0 else x.rfind("<w:tr ",0,a); e=x.find("</w:tr>",a)+7; x=x[:s0]+x[e:]`);
  refusedV(gone, /PROBLEM: approval sheet: split table must have the rows/, "a missing split row");
  // verifier on its own: the same change in the source and in all three files, so only the date checks can see it
  const verAll = (pairs, re, name) => {
    const dd = fs.mkdtempSync(path.join(TMP, "v-"));
    let t = fs.readFileSync(src, "utf8"); for (const [a, b] of pairs) t = t.split(a).join(b);
    fs.writeFileSync(path.join(dd, "src.md"), t);
    const py = `import sys,zipfile,json
pairs=json.loads(sys.argv[3]); zi=zipfile.ZipFile(sys.argv[1]); zo=zipfile.ZipFile(sys.argv[2],"w",zipfile.ZIP_DEFLATED)
n=0
for it in zi.infolist():
    b=zi.read(it.filename)
    if it.filename=="word/document.xml":
        x=b.decode()
        for a,c in pairs: n+=x.count(a); x=x.replace(a,c)
        b=x.encode()
    zo.writestr(it,b)
zo.close(); print(n)`;
    const counts = [];
    const files = ["services-agreement-el", "services-agreement-en", "approval-sheet-internal"].map((f) => {
      const o = path.join(dd, `${f}.docx`);
      counts.push(Number(execFileSync(PY.cmd, [...PY.args, "-c", py, path.join(d, `${f}.docx`), o, JSON.stringify(pairs)], { encoding: "utf8" })));
      return o; });
    ok(counts[0] > 0 && counts[1] > 0, `mutation ${name} changed both contract files (${counts})`);
    let out = "";
    try { execFileSync(PY.cmd, [...PY.args, path.join(BUILD, "verify.py"), path.join(dd, "src.md"), ...files], { stdio: "pipe" }); }
    catch (e) { out = e.status === 1 && !/Traceback/.test(String(e.stderr || "")) ? String(e.stdout || "") + String(e.stderr || "") : ""; }
    ok(/missing or out of order: 0,/.test(out) && re.test(out), `verify alone refuses ${name}, with source and files still matching${out ? "" : " (passed)"}`);
  };
  verAll([["31.03.2027", "30.03.2027"]], /Greek instalment 3: invoice date[\s\S]*English instalment 3: invoice date/, "a wrong invoice date in both languages");
  verAll([["31.01.2027", "31.01.0000"]], /6\.1 start date must be a real/, "year 0000");
  verAll([["40 ώρες", "40 ώρες"], ["| 40 hours |", "| 40 months |"], [">40 hours<", ">40 months<"]], /English Annex 4 line 'Consulting services'[\s\S]*Greek and English lines differ/, "an English unit changed in the source and the file");
  {
    // a row added to the Word table only: the source still matches sentence by sentence, the table does not
    const out = path.join(d, "extra-row.docx"), py = `import sys,zipfile
zi=zipfile.ZipFile(sys.argv[1]); zo=zipfile.ZipFile(sys.argv[2],"w",zipfile.ZIP_DEFLATED)
for it in zi.infolist():
    b=zi.read(it.filename)
    if it.filename=="word/document.xml":
        x=b.decode(); i=x.find(">Υπηρεσία<"); e=x.find("</w:tbl>",i); s=max(x.rfind("<w:tr>",0,e),x.rfind("<w:tr ",0,e)); x=x[:e]+x[s:e]+x[e:]; b=x.encode()
    zo.writestr(it,b)
zo.close()`;
    execFileSync(PY.cmd, [...PY.args, "-c", py, path.join(d, "services-agreement-el.docx"), out]);
    let o = "", code = 0;
    try { execFileSync(PY.cmd, [...PY.args, path.join(BUILD, "verify.py"), src, out, path.join(d, "services-agreement-en.docx"), path.join(d, "approval-sheet-internal.docx")], { stdio: "pipe" }); }
    catch (e) { code = e.status; o = String(e.stdout || "") + String(e.stderr || ""); }
    ok(code === 1 && /Greek Annex 4: the table in the Word file differs/.test(o) && !/Traceback/.test(o), "verify refuses a row added to the Annex 4 table in the Word file only");
  }
  verAll([["40 ώρες", "41 ώρες"], ["40 hours", "41 hours"]], /Greek Annex 4 line 'Συμβουλευτικές υπηρεσίες'[\s\S]*English Annex 4 line 'Consulting services'/, "an Annex 4 quantity that does not give the amount");
}

function refusalTests() {
  // a refusal at the builder stage must come back as ok:false (not an exception) and publish nothing
  const r = make({ ...SAMPLE, mode: "lump", n_inst: undefined, contract_no: "" }, { final: false });
  ok(r.ok, "lump draft without a contract number builds");
  // a broken copy of the lump template in the test folder; the real templates are never touched
  const tdir = path.join(TMP, "broken-templates");
  fs.mkdirSync(tdir);
  fs.writeFileSync(path.join(tdir, "lump-sum.md"), TPL("lump").replace("5.3 Η αμοιβή καταβάλλεται εφάπαξ.", "5.3 Η αμοιβή καταβάλλεται κάπως."));
  const bad = make({ ...SAMPLE, mode: "lump", n_inst: undefined }, { final: false, templates: tdir });
  ok(bad && bad.ok === false && bad.errors && bad.errors[0].detail, `a builder refusal returns ok:false with the reason${bad && bad.errors ? ": " + bad.errors[0].detail : ""}`);
  // the day changes while a final is being built: its signing date has passed, so it is not published
  // The day is asked for twice: at the checks, and when the folder is complete and only its renaming is left (the
  // second time the clock here looks at what is waiting to be published)
  let clock = 0, waiting = null;
  const C = process.env.SAK_CONTRACTS;
  const night = make({ ...SAMPLE, cli_name: "NIGHT TEST S.A.", sign_date: "2027-01-05" }, { final: true, today: () => {
    if (!clock++) return "2027-01-05";
    waiting = fs.readdirSync(C).filter((n) => n.startsWith(".incoming-")).map((n) => [...fs.readdirSync(path.join(C, n)), ...fs.readdirSync(path.join(C, n, "_internal"))].sort().join());
    return "2027-01-06";
  } });
  ok(night.ok === false && /πέρασε όσο γινόταν/.test(night.errors[0].msg) && clock === 2 && !fs.readdirSync(C).some((n) => /night-test|incoming/.test(n)),
    `a final whose signing date passes during the build is refused and nothing is published ${JSON.stringify(night.errors || night.folder)}`);
  ok(waiting && waiting.length === 1 && waiting[0] === ["_internal", "approval-sheet-internal.docx", "approval-sheet-internal.pdf", "build-log.txt", "services-agreement-el.docx", "services-agreement-el.pdf", "services-agreement-en.docx", "services-agreement-en.pdf", "source.md", "values.json"].join(),
    `… and the date is looked at again when the folder is complete, just before it is published ${JSON.stringify(waiting)}`);
}

function lockTests() {
  const lock = path.join(RUNTIME, "staging", ".lock");
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  if (fs.existsSync(lock)) { ok(false, "a lock already exists; is a build running?"); return; }
  fs.mkdirSync(lock); fs.writeFileSync(path.join(lock, "pid"), "999999");   // owner gone
  const r = make({ ...SAMPLE, cli_afm: "1" }, { final: true });               // refused by validation before the lock
  ok(!r.ok && fs.existsSync(lock), "validation refusals do not touch the lock");
  const before = fs.existsSync(process.env.SAK_CONTRACTS) ? fs.readdirSync(process.env.SAK_CONTRACTS).length : 0;
  const r2 = make({ ...SAMPLE, mode: "lump", n_inst: undefined }, { final: false });
  ok(r2.ok && !fs.existsSync(lock), `a stale lock (dead owner) is taken over and released${r2.ok ? "" : ": " + JSON.stringify(r2.errors)}`);
  fs.mkdirSync(lock); fs.writeFileSync(path.join(lock, "pid"), String(process.pid));  // live owner, an hour old
  const old = (Date.now() - 3600 * 1000) / 1000; fs.utimesSync(lock, old, old);
  const r3 = make({ ...SAMPLE, mode: "lump", n_inst: undefined }, { final: false });
  ok(!r3.ok && fs.existsSync(path.join(lock, "pid")), "a live lock blocks a second build, however old");
  fs.rmSync(lock, { recursive: true, force: true });
  fs.mkdirSync(`${lock}.takeover`);                                           // guard left by a crash, no .lock
  const r4 = make({ ...SAMPLE, mode: "lump", n_inst: undefined }, { final: false });
  ok(!r4.ok && !fs.existsSync(lock), "a leftover takeover guard keeps builds out (fail closed)");
  fs.rmSync(`${lock}.takeover`, { recursive: true, force: true });
  const after = fs.readdirSync(process.env.SAK_CONTRACTS).filter((n) => !n.startsWith("."));
  ok(after.length === before + 1 && !fs.readdirSync(process.env.SAK_CONTRACTS).some((n) => n.startsWith(".incoming")), "refused builds publish nothing and leave no partial folder");
}

// The kit goes to git, the personal data never does. No value of the private files (the provider's details, the
// provider and client fields of every contract ever made, the private word list) may be in any file of the kit.
// A hit is reported as kit file and line plus the private file kind and key: the value itself is never printed.
// sources: Map of private file → kind (provider | values | words). Returns { hits, values, unread }.
function privacyScan(kitFiles, sources, root) {
  // compared folded (no accents, lower case, final sigma as sigma), so capitals without accents are the same text
  const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ");
  // the words alone, with one space where anything else stood: a name whose space became a hyphen, an underscore or a
  // dot (a file name, an address, a handle) is the same words
  // (characters that are not seen at all, a soft hyphen or a zero-width space, are taken out first: they part nothing)
  const squash = (s) => fold(s).replace(/\p{Cf}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const compact = (s) => fold(s).replace(/\p{Cf}/gu, "").replace(/[\s\-.()/+]/g, "");       // no separators: a number in any grouping
  // a line as a program or a browser would read it: \u and \x escapes, numeric character references and
  // percent-encoding turned back into the characters they stand for (a value written that way is still the value)
  const point = (m, hex) => { try { return String.fromCodePoint(parseInt(hex, 16)); } catch (e) { return m; } };
  // Named references become the character they stand for, so that both sides are folded the same way: the Latin-1
  // names (&nbsp; … &yuml;, characters 160 to 255 in this order), the Greek letters and a few more. A name that is not
  // in the list is a letter with a mark when it reads so (&ccaron; → c; the mark does not count here) and otherwise
  // stands where a space or a sign stands (&commat; &period; …), so it parts words.
  const LATIN1 = ("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest "
    + "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig "
    + "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml").split(" ");
  const GREEK_UP = "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho - Sigma Tau Upsilon Phi Chi Psi Omega".split(" ");          // 913 to 937
  const GREEK_LOW = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf sigma tau upsilon phi chi psi omega".split(" ");   // 945 to 969
  const NAMED = new Map([...LATIN1.map((n, i) => [n, String.fromCharCode(160 + i)]), ...GREEK_UP.map((n, i) => [n, String.fromCharCode(913 + i)]), ...GREEK_LOW.map((n, i) => [n, String.fromCharCode(945 + i)]),
    ["OElig", "Œ"], ["oelig", "œ"], ["Scaron", "Š"], ["scaron", "š"], ["Yuml", "Ÿ"], ["epsi", "ε"], ["epsiv", "ε"], ["lstrok", "ł"], ["Lstrok", "Ł"], ["dstrok", "đ"], ["Dstrok", "Đ"], ["imath", "ı"], ["inodot", "ı"]]);
  const named = (m, n) => NAMED.get(n) || (/^[A-Za-z](?:acute|grave|circ|uml|tilde|cedil|ring|caron|macr|breve|ogon|dot)$/.test(n) ? n[0] : " ");
  const decode = (l) => l.replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, point).replace(/\\u([0-9a-fA-F]{4})/g, point).replace(/\\x([0-9a-fA-F]{2})/g, point)
    .replace(/\\[nrtfvb0]/g, " ")   // a line break or a tab written inside a string of a program
    .replace(/&#x([0-9a-fA-F]{1,6});/g, point).replace(/&#(\d{1,7});/g, (m, d) => point(m, Number(d).toString(16))).replace(/&([A-Za-z][A-Za-z0-9]{1,31});/g, named)
    .replace(/(?:%[0-9a-fA-F]{2})+/g, (m) => { try { return decodeURIComponent(m); } catch (e) { return m; } });
  // identity fields: names, addresses, tax offices, tax and registry numbers, emails, phones, bank details; not a signatory's role
  const identity = (k) => (/^(prov|cli)_/.test(k) && !/_rep_role$/.test(k)) || ["bank", "iban", "contract_owner"].includes(k);
  // { text, whole, compact, from }: whole values of at least 4 characters. A value is looked for as whole words (the
  // name of a tax office is not found inside a longer word that ends the same way); a word of the private list is
  // looked for anywhere, also inside a word. A text that is both is looked for anywhere: the wider rule wins, whichever
  // of the two was read first
  const priv = [];
  const add = (key, val, from) => {
    for (const s of typeof val === "string" ? [val] : val && typeof val === "object" ? [val.el, val.en] : []) {
      if (typeof s !== "string") continue;
      const text = squash(s), digits = s.replace(/\D/g, "");
      if (text.length < 4 || priv.some((x) => x.text === text)) continue;
      // numbers (tax and registry numbers, phones, IBAN) are also compared without separators, a phone also without its country code
      const comp = digits.length >= 7 ? [compact(s)] : [];
      if (/_phone$/.test(key) && /^(00)?30\d{10}$/.test(digits)) comp.push(digits.slice(-10));
      priv.push({ text, whole: true, compact: comp, from });
    }
  };
  let contractNo = 0, unread = 0;
  for (const [f, kind] of sources) {
    let txt, d;
    try { txt = fs.readFileSync(f, "utf8"); if (kind !== "words") d = JSON.parse(txt); } catch (e) { unread++; continue; }
    if (kind === "words") {
      // both kinds of line: words refused in contracts, and words that only the kit must not hold (kit:)
      txt.split(/\r?\n/).forEach((w, i) => {
        const s = squash(w.trim().replace(/^kit:/i, ""));
        if (s.length < 4 || w.trim().startsWith("#")) return;
        const same = priv.find((x) => x.text === s);
        if (same) same.whole = false; else priv.push({ text: s, whole: false, compact: [], from: `private word list, line ${i + 1}` });
      });
      continue;
    }
    if (kind === "template") d = d && d.values;   // the saved template: its internal fields can name a person
    if (!d || typeof d !== "object" || Array.isArray(d)) continue;
    // contracts are numbered here, not named: the folder name holds the client's name
    const label = kind === "provider" ? "provider details" : kind === "template" ? "contract template" : `values of contract ${++contractNo}`;
    // a record made with the kit's own fictional parties (the test sample, the demo data) repeats their values. Only a
    // group (provider or client) that carries the kit's made-up tax number is let off, and only where it equals the
    // sample: a real party never is, whatever its values.
    const afm = (k) => String(d[k] || "").replace(/\s/g, "");
    const fictional = { prov: afm("prov_afm") === FICTIONAL_AFM.prov, cli: afm("cli_afm") === FICTIONAL_AFM.cli };
    for (const [k, val] of Object.entries(d)) {
      if (!identity(k)) continue;
      if (fictional[k.startsWith("cli_") ? "cli" : "prov"] && JSON.stringify(val) === JSON.stringify(SAMPLE[k])) continue;
      add(k, val, `${label}: ${k}`);
    }
  }
  const edge = (ch) => ch === undefined || !/[\p{L}\p{N}]/u.test(ch);
  const find = (hay, needle, whole) => {
    for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) if (!whole || (edge(hay[i - 1]) && edge(hay[i + needle.length]))) return i;
    return -1;
  };
  // Two streams of some lines, each remembering the line of every character: the words with single spaces, and
  // everything without separators. A value split over two lines, or a number written with dashes, is still found.
  // Both are made of the lines as written and, where that differs, of the lines with their escapes turned back.
  // Returns the search: a private value → the line (from 0) it is first found on, or null.
  const finder = (written) => {
    const stream = (lines, fn, gap) => {
      let s = ""; const at = [];
      lines.forEach((l, i) => { const x = fn(l); if (!x) return; if (s && gap) { s += gap; at.push(i); } s += x; for (let k = 0; k < x.length; k++) at.push(i); });
      return { s, at };
    };
    const read = written.map(decode), forms = read.some((l, i) => l !== written[i]) ? [written, read] : [written];
    const W = forms.map((ls) => stream(ls, squash, " ")), C = forms.map((ls) => stream(ls, compact, ""));
    return (x) => {
      for (const w of W) { const i = find(w.s, x.text, x.whole); if (i >= 0) return w.at[i]; }
      for (const c of x.compact) for (const s of C) { const i = find(s.s, c, false); if (i >= 0) return s.at[i]; }
      return null;
    };
  };
  const hits = [], privatelyNamed = new Set();
  kitFiles.forEach((f, no) => {
    // The name of the file, with its folders, is published too. A file whose name holds a private value is never
    // called by its name here, in any message: it is called by its place in the list of the kit's files.
    const rel = path.relative(root, f), inName = finder([rel]), found = priv.filter((x) => inName(x) !== null);
    const label = found.length ? `kit file ${no + 1} of ${kitFiles.length}` : rel;
    if (found.length) privatelyNamed.add(f);
    for (const x of found) hits.push(`${label}: its name or folder ← ${x.from}`);
    let text;
    try { text = fs.readFileSync(f, "utf8"); } catch (e) { hits.push(`${label}: could not be read`); return; }
    const inText = finder(text.split("\n"));
    for (const x of priv) { const line = inText(x); if (line !== null) hits.push(`${label}:${line + 1} ← ${x.from}`); }
  });
  return { hits, values: priv.length, unread, named: privatelyNamed };
}

// Every file under a folder. follow: links are followed (a private file kept elsewhere and linked here is still a
// private file), each real folder once; a link that leads nowhere is listed, so that it is noticed. Without follow
// a link is listed as it is and never entered (the kit: a link in it is itself a fault).
function walk(d, skip, follow = false, out = [], seen = new Set()) {
  let here;
  try { here = fs.realpathSync(d); } catch (e) { return out; }
  if (seen.has(here)) return out;
  seen.add(here);
  for (const name of fs.readdirSync(d).sort()) {
    const p = path.join(d, name);
    let st;
    try { st = follow ? fs.statSync(p) : fs.lstatSync(p); } catch (e) { out.push(p); continue; }
    if (st.isDirectory()) { if (!skip.includes(name)) walk(p, skip, follow, out, seen); } else out.push(p);
  }
  return out;
}
// The private files to compare the kit with: under the given folders (links followed), and the files named one by
// one with their backups. Map of file → kind.
const PRIVATE_KIND = (f) => ({ "provider.json": "provider", "values.json": "values", "template.json": "template", "leak-words.txt": "words" })[path.basename(f).replace(/\.bak$/, "")] || null;
function privateSources(roots, named) {
  const sources = new Map();
  // there: the name exists, also as a link that leads nowhere (a volume that is not connected). Such a source is
  // listed all the same: it cannot be read, and the check that every private file was read then fails
  const there = (p) => { try { fs.lstatSync(p); return true; } catch (e) { return false; } };
  for (const r of roots) {
    if (!r || !there(r)) continue;
    if (!fs.existsSync(r)) { sources.set(path.resolve(r), "unavailable"); continue; }
    for (const f of walk(r, [], true)) if (PRIVATE_KIND(f)) sources.set(path.resolve(f), PRIVATE_KIND(f));
  }
  for (const [file, kind] of named) for (const f of file ? [file, `${file}.bak`] : []) if (there(f)) sources.set(path.resolve(f), kind);
  return sources;
}

// On a machine without private data (a fresh clone) there is nothing to compare and the check passes.
function privacyTests() {
  const files = walk(KIT, ["node_modules", ".git"]);
  const links = files.filter((f) => fs.lstatSync(f).isSymbolicLink()).length;
  ok(!links, `kit: no link in it (${links}): git would publish where it leads, not what it holds`);
  // files that belong with the personal data or are left behind by a save, an editor or the system: none in the kit,
  // and git ignores each of those kinds, should one be dropped in it by mistake
  const PRIVATE_NAMES = ["provider.json", "catalog.json", "template.json", "client.json", "values.json", "leak-words.txt", ".DS_Store"];
  const STRAY_ENDS = ["doc", "docx", "pdf", "zip", "damaged", "new", "old", "tmp", "orig", "pyc"];
  const stray = files.filter((f) => STRAY_ENDS.includes(path.extname(f).slice(1).toLowerCase()) || /\.bak/i.test(path.basename(f)) || /^\.env/.test(path.basename(f)) || PRIVATE_NAMES.includes(path.basename(f)));
  // reported below, once it is known which names are private themselves: those are never printed
  const strayReport = (namedPrivately) => ok(!stray.length, `kit: no built document, archive, backup, private or system file in it ${JSON.stringify(stray.map((f) => (namedPrivately.has(f) ? `kit file ${files.indexOf(f) + 1} of ${files.length}` : path.relative(KIT, f))))}`);
  const ignored = fs.readFileSync(path.join(KIT, ".gitignore"), "utf8").split("\n");
  const mustIgnore = ["node_modules/", "__pycache__/", "*.bak*", ".env*", "contracts/", "_internal/", ...STRAY_ENDS.map((e) => `*.${e}`), ...PRIVATE_NAMES];
  ok(mustIgnore.every((p) => ignored.includes(p)), `kit: git ignores every kind of file the kit must not hold ${JSON.stringify(mustIgnore.filter((p) => !ignored.includes(p)))}`);
  // the scan itself, on made-up private files: the forms of a value it must still find, and what it must let off
  {
    const dir = path.join(TMP, "privacy"); fs.mkdirSync(dir);
    const pf = path.join(dir, "provider.json"), wf = path.join(dir, "leak-words.txt"), vf = path.join(dir, "values.json");
    fs.writeFileSync(pf, JSON.stringify({ prov_afm: "555555559", prov_contact_phone: "+30 231 0555123", prov_rep_name: "Ζήνων Ξεκλείδωτος", prov_trade: "QZX", prov_doy: "Ψαρών", prov_rep_role: { el: "Διαχειριστής", en: "Managing Partner" } }));
    fs.writeFileSync(wf, "# comment\nkit:zzsurname\nzzhandle\nabc\n");
    fs.writeFileSync(vf, JSON.stringify({ prov_afm: "555555559", iban: SAMPLE.iban, cli_afm: FICTIONAL_AFM.cli, cli_name: SAMPLE.cli_name, cli_email: "real@client.example" }));
    const scan = (text) => { const f = path.join(dir, "kit-file.txt"); fs.writeFileSync(f, text); return privacyScan([f], new Map([[pf, "provider"], [wf, "words"], [vf, "values"]]), dir).hits.map((h) => h.replace(/^.*← /, "")).join(); };
    ok(scan("καλέστε 2310-555-123 σήμερα") === "provider details: prov_contact_phone", "privacy scan: a phone written with dashes and without its country code");
    ok(scan("ο ΖΗΝΩΝ\n   ΞΕΚΛΕΙΔΩΤΟΣ υπογράφει") === "provider details: prov_rep_name", "privacy scan: a name in capitals without accents, split over two lines");
    ok(scan("ΑΦΜ 555 555 559") === "provider details: prov_afm", "privacy scan: a tax number written in groups");
    ok(scan("ΔΟΥ ΨΑΡΩΝ.") === "provider details: prov_doy" && scan("ψαρωνυμία, αψαρών, QZX, Managing Partner, abc") === "", "privacy scan: a value only as whole words; a 3-character value, a role and a 3-character word never");
    ok(scan("x zzSURNAME y") === "private word list, line 2" && scan("xzzhandlex") === "private word list, line 3", "privacy scan: both kinds of line of the private word list");
    ok(scan(`${SAMPLE.cli_name}, ${SAMPLE.cli_afm}`) === "", "privacy scan: the fictional client of the kit's sample is let off");
    ok(scan(SAMPLE.iban) === "values of contract 1: iban" && scan("real@client.example") === "values of contract 1: cli_email", "privacy scan: a real party is never let off, also where its value equals the sample's");
    // the same name with its space written as something else, and the same text written in escapes
    ok(["zinon-ζήνων-ξεκλείδωτος.pdf", "Ζήνων_Ξεκλείδωτος", "Ζήνων.Ξεκλείδωτος", "ζηνων  –  ξεκλειδωτος"].every((t) => scan(t) === "provider details: prov_rep_name") && scan("real client example") === "values of contract 1: cli_email",
      "privacy scan: a name whose space became a hyphen, an underscore, a dot or a dash");
    const esc = (s) => [...s].map((ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0")).join("");
    const ent = (s, hex) => [...s].map((ch) => (hex ? `&#x${ch.codePointAt(0).toString(16)};` : `&#${ch.codePointAt(0)};`)).join("");
    ok(scan(`"${esc("Ζήνων Ξεκλείδωτος")}"`) === "provider details: prov_rep_name" && scan(`x ${esc("Ψαρών")} y`) === "provider details: prov_doy" && scan(esc("zzhandle")) === "private word list, line 3",
      "privacy scan: a value written in \\u escapes");
    ok(scan(ent("Ζήνων Ξεκλείδωτος")) === "provider details: prov_rep_name" && scan(ent("Ψαρών", true)) === "provider details: prov_doy" && scan(`?q=${encodeURIComponent("Ζήνων Ξεκλείδωτος")}&x=1`) === "provider details: prov_rep_name"
      && scan(`mailto:${encodeURIComponent("real@client.example")}`) === "values of contract 1: cli_email", "privacy scan: a value written in character references or percent-encoding");
    ok(scan("100% σίγουρο, %zz, &#; \\u12 \\u{110000} &#99999999;") === "", "privacy scan: text that only looks like an escape is read as written");
    ok(scan("Ζήνων&nbsp;Ξεκλείδωτος") === "provider details: prov_rep_name" && scan('"Ζήνων\\nΞεκλείδωτος"') === "provider details: prov_rep_name" && scan("real&commat;client&period;example") === "values of contract 1: cli_email"
      && scan("&Psi;&alpha;&rho;&omega;&nu;") === "provider details: prov_doy", "privacy scan: a value written with named references, or with a line break written inside a string");
    ok(scan("fish &amp; chips; R&D; AT&T; a\\nb; &Psi; &rho; &nosuchname;") === "", "privacy scan: ordinary text with such marks gives no hit");
    // the names of files and folders are published too; a hit there never prints the name
    const inName = (rel) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, "harmless"); const h = privacyScan([f], new Map([[pf, "provider"], [wf, "words"], [vf, "values"]]), dir).hits.join(); fs.rmSync(f); return h; };
    ok(inName("notes/Ζήνων-Ξεκλείδωτος.md") === "kit file 1 of 1: its name or folder ← provider details: prov_rep_name" && inName("ΖΗΝΩΝ_ΞΕΚΛΕΙΔΩΤΟΣ/a.txt") === "kit file 1 of 1: its name or folder ← provider details: prov_rep_name"
      && inName("docs/zzhandle-notes.md") === "kit file 1 of 1: its name or folder ← private word list, line 3" && inName("notes/harmless.md") === "", "privacy scan: a private value in the name of a file or a folder is found, and reported without the name");
    // a file with a private name and another private value inside: no message about it prints the name
    const twice = (() => { const f = path.join(dir, "Ζήνων-Ξεκλείδωτος.txt"); fs.writeFileSync(f, "ΑΦΜ 555555559"); const h = privacyScan([f], new Map([[pf, "provider"]]), dir); fs.rmSync(f); return h; })();
    ok(twice.hits.length === 2 && twice.named.size === 1 && twice.hits.every((h) => /^kit file 1 of 1/.test(h) && !/ζήνων|ξεκλείδωτος/i.test(h)) && twice.hits.some((h) => /:1 ← provider details: prov_afm$/.test(h)), `privacy scan: a file whose name is private is called by its number in every message ${twice.hits.length}`);
    // letters that have no simpler form are compared as themselves, however they are written; unseen characters part nothing
    fs.writeFileSync(pf, JSON.stringify({ prov_contact_name: "Søren Straße", prov_rep_name: "Ærø Œuvre" }));
    ok(["S&oslash;ren Stra&szlig;e", "S\\u00f8ren Stra\\xdfe", "Sø&shy;ren Stra\u200bße", "SØREN&nbsp;STRASSE".replace("SS", "ß")].every((t) => scan(t) === "provider details: prov_contact_name") && scan("&AElig;r&oslash; &OElig;uvre") === "provider details: prov_rep_name"
      && scan("Soren Strasse, Aero Oeuvre, S&ccaron;ren") === "", "privacy scan: named references for letters without a simpler form (ø, ß, æ, œ), and characters that are not seen");
    // a text that is both a value and a word of the private list is found inside a word too, whichever was read first
    fs.writeFileSync(wf, "kit:ψαρών\nzzhandle\n");
    const both = (order) => { const f = path.join(dir, "kit-file.txt"); fs.writeFileSync(f, "αψαρώνω"); return privacyScan([f], new Map(order.map((x) => [x, x === pf ? "provider" : "words"])), dir).hits.length; };
    ok(both([pf, wf]) === 1 && both([wf, pf]) === 1 && both([pf]) === 0, "privacy scan: a value that is also on the private word list is found inside a word, in either order");
    fs.writeFileSync(vf, "{not json");
    ok(privacyScan([], new Map([[vf, "values"]]), dir).unread === 1, "privacy scan: a private file that cannot be read is counted");
  }
  // finding the private files: also when one is a link to a file kept elsewhere, or sits in a linked folder; a
  // folder that links back to itself is walked once
  if (!CAN.symlink) skip(NO.symlink, "privacy: private files behind links are found, and a link that leads nowhere is counted as not read");
  else {
    const dir = path.join(TMP, "privacy-sources"), away = path.join(TMP, "privacy-away");
    fs.mkdirSync(path.join(dir, "contracts"), { recursive: true }); fs.mkdirSync(path.join(away, "old", "_internal"), { recursive: true });
    fs.writeFileSync(path.join(away, "kept-elsewhere.json"), JSON.stringify({ prov_rep_name: "Ζήνων Ξεκλείδωτος" }));
    fs.writeFileSync(path.join(away, "old", "_internal", "values.json"), JSON.stringify({ cli_email: "real@client.example" }));
    fs.symlinkSync(path.join(away, "kept-elsewhere.json"), path.join(dir, "provider.json"));
    fs.symlinkSync(path.join(away, "old"), path.join(dir, "contracts", "2026-01-01_old"));
    fs.symlinkSync(dir, path.join(dir, "contracts", "loop"));
    const found = privateSources([dir], []), kit = path.join(TMP, "privacy-kit");
    fs.mkdirSync(kit); fs.writeFileSync(path.join(kit, "a.txt"), "ο Ζήνων Ξεκλείδωτος, real@client.example");
    const r = privacyScan([path.join(kit, "a.txt")], found, kit);
    ok(found.size === 2 && [...found.values()].sort().join() === "provider,values" && r.hits.length === 2 && !r.unread, `privacy: private files behind links are found and compared (${found.size} files, ${r.hits.length} hits)`);
    fs.symlinkSync(path.join(away, "no-such-file"), path.join(dir, "template.json"));
    ok(privacyScan([], privateSources([dir], []), kit).unread === 1, "privacy: a private file whose link leads nowhere is counted as not read");
    // the same for a private folder, or a file named one by one, that is a link to something not there (a volume
    // that is not connected): listed and counted as not read, not passed over; a name that does not exist is no source
    fs.symlinkSync(path.join(away, "not-connected"), path.join(TMP, "privacy-root-link"));
    fs.symlinkSync(path.join(away, "not-connected.json"), path.join(TMP, "privacy-named-link.json"));
    const gone = privateSources([path.join(TMP, "privacy-root-link"), path.join(TMP, "privacy-no-such-folder")], [[path.join(TMP, "privacy-named-link.json"), "provider"], [path.join(TMP, "privacy-no-such-file.json"), "provider"]]);
    ok(gone.size === 2 && privacyScan([], gone, kit).unread === 2, `privacy: a private folder or file behind a link that leads nowhere is counted as not read (${gone.size})`);
  }
  // private sources: every personal data folder there may be on this computer (the usual one, and the one
  // SAK_DATA_DIR named), and every place the environment had pointed the kit at; backups too
  const sources = privateSources([...PERSONAL, OUTER.contracts], [[OUTER.provider, "provider"], [OUTER.template, "template"], [OUTER.words, "words"]]);
  COMPARED = sources.size;
  // a folder that was named as the personal data and holds none of it is a mistyped name, not a clean result
  if (OUTER.data) ok([...sources.keys()].some((f) => paths.within(f, path.resolve(OUTER.data))), "privacy: the folder SAK_DATA_DIR names holds personal data to compare the kit with");
  if (process.env.SAK_EXPECT_PRIVATE) ok(sources.size > 0, "privacy: personal data was found on this computer to compare the kit with (SAK_EXPECT_PRIVATE)");
  if (!sources.size) { strayReport(new Set()); ok(true, "privacy: no private data on this machine, nothing to compare"); return; }
  const r = privacyScan(files, sources, KIT);
  strayReport(r.named);
  ok(!r.unread, `privacy: every private file was read (${r.unread} could not be)`);
  ok(!r.hits.length, `privacy: no private value in any file of the kit (${r.values} values from ${sources.size} private files, ${files.length} kit files)${r.hits.length ? "\n  " + r.hits.slice(0, 30).join("\n  ") : ""}`);
}

// Demo data (4_demo) and its launcher: fictional, complete, good for a final as it is, and never on the personal data.
async function demoTests() {
  const D = (n) => JSON.parse(fs.readFileSync(path.join(KIT, "4_demo", `demo-${n}.json`), "utf8"));
  const prov = D("provider"), cli = D("client"), cat = D("catalog"), tpl = D("template");
  const keys = (g) => FIELDS.filter((f) => f.group === g).map((f) => f.key);
  const full = (o, g) => Object.keys(o).every((k) => keys(g).includes(k)) && keys(g).every((k) => (typeof o[k] === "string" ? o[k].trim() : o[k] && o[k].el && o[k].en));
  ok(full(prov, "provider") && full(cli, "client"), "demo: the provider and client files hold every field of their group and nothing else");
  ok([...keys("provider"), ...keys("client")].every((k) => JSON.stringify({ ...prov, ...cli }[k]) === JSON.stringify(SAMPLE[k])), "demo: the same fictional parties as the test sample");
  ok(prov.prov_afm === FICTIONAL_AFM.prov && cli.cli_afm === FICTIONAL_AFM.cli && Object.entries({ ...prov, ...cli }).filter(([k]) => /email$/.test(k)).every(([, e]) => /\.example$/.test(e)), "demo: the kit's made-up tax numbers, and .example addresses only");
  const c = validateCatalog(cat.items), t = validateTemplate(tpl.values);
  ok(!c.errors.length && JSON.stringify(c.items) === JSON.stringify(cat.items), `demo catalog: valid, in the shape the form saves ${JSON.stringify(c.errors)}`);
  ok(["external", "internal", "application"].every((ty) => cat.items.filter((x) => x.pentest === ty).length === 1) && new Set(cat.items.filter((x) => x.pentest).map((x) => x.price)).size === 3, "demo catalog: one row per penetration test type, each with its own price");
  ok(!t.errors.length && tpl.example === false && JSON.stringify(t.values) === JSON.stringify(tpl.values), `demo template: valid, in the shape the form saves, not marked as the example ${JSON.stringify(t.errors)}`);
  ok(tpl.values.services.every((l) => cat.items.some((x) => x.name.el === l.name.el && x.name.en === l.name.en && x.cat === l.cat && x.unit === l.unit && (x.pentest || "") === (l.pentest || ""))), "demo template: every line is a row of the demo catalog");
  const fin = validate({ ...tpl.values, ...prov, ...cli, contract_no: "2027-001", sign_date: localToday(), start_date: "2031-01-01" }, true);
  ok(!fin.errors.length, `demo: template, provider and client together give a valid final ${JSON.stringify(fin.errors)}`);
  // the launcher itself, on a demo folder of the tests' own. The demo decides every place it reads or writes: places
  // named in the environment are not followed (each of them points at a decoy here, and the decoys must stay as they are)
  const dir = path.join(TMP, "demo"), decoy = path.join(TMP, "decoy");
  const PLACES = { SAK_CONTRACTS: "contracts", SAK_PROVIDER_FILE: "provider.json", SAK_CATALOG_FILE: "catalog.json", SAK_TEMPLATE_FILE: "template.json", SAK_LEAK_WORDS_FILE: "leak-words.txt", SAK_DEMO_CLIENT_FILE: "client.json" };
  fs.mkdirSync(path.join(decoy, "contracts"), { recursive: true });
  for (const n of Object.values(PLACES).filter((x) => x !== "contracts")) fs.writeFileSync(path.join(decoy, n), "decoy");
  const tree = (d) => fs.readdirSync(d, { recursive: true }).sort().map((n) => { const p = path.join(d, String(n)), st = fs.lstatSync(p); return `${n}:${st.isFile() ? fs.readFileSync(p, "utf8") : st.isSymbolicLink() ? "link" : "dir"}`; }).join("\n");
  const decoyBefore = tree(decoy), dataBefore = tree(process.env.SAK_DATA_DIR);
  const env = { ...process.env, ...Object.fromEntries(Object.entries(PLACES).map(([k, n]) => [k, path.join(decoy, n)])), SAK_DEMO_DIR: dir, SAK_PORT: String(19800 + Math.floor(Math.random() * 100)), SAK_NO_OPEN: "1", SAK_PRINT_TOKEN: "1" };
  // (the launcher of this system: the .command file is a plain sh script, the .bat file is for Windows)
  const srv = launch("start-demo", env);
  const { token, port } = await new Promise((resolve, reject) => {
    let out = ""; const timer = setTimeout(() => reject(new Error("the demo did not start")), 20000);
    srv.stdout.on("data", (ch) => { out += ch; const m = out.match(/token ([0-9a-f]{48})/), u = out.match(/http:\/\/127\.0\.0\.1:(\d+)\//); if (m && u) { clearTimeout(timer); resolve({ token: m[1], port: Number(u[1]) }); } });
  });
  const base = `http://127.0.0.1:${port}`, H = { "X-Token": token };
  const get = async (u) => (await fetch(base + u, { headers: H })).json();
  const post = async (u, body) => (await fetch(base + u, { method: "POST", headers: { ...H, "Content-Type": "application/json", Origin: base }, body: JSON.stringify(body) })).json();
  try {
    const info = await get("/api/info"), p1 = await get("/api/provider"), c1 = await get("/api/catalog"), t1 = await get("/api/template");
    ok(info.demo === true && info.demo_client.cli_name === cli.cli_name && Object.keys(info.demo_client).length === keys("client").length && /[\\/]demo[\\/]contracts$/.test(info.contracts), "demo launcher: the page is told it is the demo, and gets the demo client");
    ok(p1.prov_trade === prov.prov_trade && c1.items.length === cat.items.length && !c1.problem && t1.example === false && !t1.problem && t1.values.services.length === tpl.values.services.length, "demo launcher: provider, catalog and template come from 4_demo");
    ok((await get("/api/suggest?year=2027")).contract_no === "2027-001", "demo launcher: contract numbers start from the demo's own folder");
    // the three saves land in the demo folder; the kit's own demo files stay as they are
    const seed = () => fs.readdirSync(path.join(KIT, "4_demo")).sort().map((n) => n + ":" + fs.readFileSync(path.join(KIT, "4_demo", n), "utf8")).join("\n");
    const before = seed();
    const s1 = await post("/api/provider", { ...p1, prov_contact_name: "Άλλος Υπεύθυνος" }), s2 = await post("/api/catalog", { items: c1.items.slice(0, 6) }), s3 = await post("/api/template", { values: { ...t1.values, res_vcpu: "16" } });
    const rd = (n) => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8"));
    ok(s1.ok && s2.ok && s3.ok && rd("provider.json").prov_contact_name === "Άλλος Υπεύθυνος" && rd("catalog.json").items.length === 6 && rd("template.json").values.res_vcpu === "16" && fs.existsSync(path.join(dir, "provider.json.bak")) && seed() === before,
      "demo launcher: saves land in the demo folder and leave the kit's demo files alone");
    ok(tree(decoy) === decoyBefore, "demo launcher: places named in the environment are not followed");
    if (CAN.modes) ok((fs.statSync(dir).mode & 0o777) === 0o700 && (fs.statSync(path.join(dir, "provider.json")).mode & 0o777) === 0o600, "demo launcher: the demo folder and its files are the user's alone");
    else skip(NO.modes, "demo launcher: the demo folder and its files are the user's alone");
    // a contract through the demo, as a visitor of the page would make it: a draft and a final, each with its Word
    // and PDF files, in the demo's own contracts folder (the whole way on this system: Python, LibreOffice, publishing)
    if (!QUICK) {
      await post("/api/catalog", { items: c1.items });
      const vals = { ...t1.values, ...p1, ...info.demo_client, contract_no: "2027-001", sign_date: localToday(), start_date: "2031-01-01" };
      const draft = await post("/api/make", { values: vals, final: false }), fin2 = await post("/api/make", { values: vals, final: true });
      const made = (r) => r.ok && ["services-agreement-el", "services-agreement-en", "approval-sheet-internal"].every((f) => ["docx", "pdf"].every((x) => fs.statSync(path.join(dir, "contracts", r.folder, `${f}.${x}`)).size > 1000));
      ok(made(draft) && made(fin2) && /_draft$/.test(draft.folder) && !/_draft/.test(fin2.folder), `demo launcher: a draft and a final are built in the demo's own contracts folder ${JSON.stringify([draft.errors || draft.folder, fin2.errors || fin2.folder]).slice(0, 400)}`);
      ok(tree(decoy) === decoyBefore && tree(process.env.SAK_DATA_DIR) === dataBefore, "demo launcher: … and nothing reaches the places the environment named or the personal data folder");
    }
  } finally { ok(await gone(srv, port), "demo launcher: the form the tests started is stopped, with what it started itself"); }

  // The check of the demo folder, on a made-up personal folder (never the real one: a check that failed would write
  // into it). Every refusal must come before anything is created or copied.
  const { prepareDemo, checkDemo } = require(path.join(KIT, "2_form", "demo.js"));
  const fake = path.join(TMP, "Fake-Personal"), spare = path.join(TMP, "demo-spare");
  fs.mkdirSync(path.join(fake, "contracts"), { recursive: true });
  for (const n of ["provider.json", "provider.json.bak", "catalog.json", "template.json", "leak-words.txt"]) fs.writeFileSync(path.join(fake, n), `real ${n}`);
  const fakeBefore = tree(fake);
  const start = (d) => { try { prepareDemo({ SAK_DEMO_DIR: d }, { personal: fake, kit: KIT }); return "started"; } catch (e) { return /^demo mode needs its own data folder/.test(e.message) ? "refused" : `failed: ${e.message}`; } };
  const link = (target, name) => { const l = path.join(TMP, name); fs.symlinkSync(target, l); return l; };
  ok(start(fake) === "refused" && start(path.join(fake, "contracts")) === "refused" && start(path.join(fake, "new", "demo")) === "refused" && !fs.existsSync(path.join(fake, "new")), "demo folder: the personal folder, a folder in it and a new folder under it are refused");
  ok(start(TMP) === "refused" && start(path.dirname(TMP)) === "refused", "demo folder: a folder that holds the personal folder is refused");
  ok(start(fake.toUpperCase()) === "refused" && start(path.join(fake.toLowerCase(), "x")) === "refused", "demo folder: the personal folder written in other capitals is refused");
  if (CAN.symlink) ok(start(link(fake, "link-personal")) === "refused" && start(link(path.join(fake, "contracts"), "link-contracts")) === "refused" && start(path.join(TMP, "link-personal", "deeper", "demo")) === "refused", "demo folder: a link that leads into the personal folder is refused");
  else skip(NO.symlink, "demo folder: a link that leads into the personal folder is refused");
  // a demo folder of its own in which one place is a link, or is the same file as a personal one under another name
  let plantedNo = 0;
  const planted = (name, plant) => { const d = path.join(TMP, `demo-planted-${++plantedNo}`); fs.mkdirSync(d); plant(path.join(d, name)); const r = start(d); return r === "refused" && fs.readdirSync(d).length === 1; };
  if (CAN.symlink) ok(planted("provider.json", (p) => fs.symlinkSync(path.join(fake, "provider.json"), p)) && planted("catalog.json.bak", (p) => fs.symlinkSync(path.join(fake, "catalog.json"), p)) && planted("contracts", (p) => fs.symlinkSync(path.join(fake, "contracts"), p))
    && planted("template.json.new", (p) => fs.symlinkSync(path.join(fake, "template.json"), p)) && planted("leak-words.txt", (p) => fs.symlinkSync(path.join(spare, "elsewhere.txt"), p)),
    "demo folder: a place in it that is a link (a file, its backup, the contracts folder) is refused, and nothing is copied");
  else skip(NO.symlink, "demo folder: a place in it that is a link is refused, and nothing is copied");
  if (CAN.hardlink) ok(planted("provider.json", (p) => fs.linkSync(path.join(fake, "provider.json"), p)) && planted("provider.json.bak", (p) => fs.linkSync(path.join(fake, "provider.json.bak"), p)), "demo folder: a file in it that is a personal file under a second name (hard link) is refused");
  else skip(NO.hardlink, "demo folder: a file in it that is a personal file under a second name (hard link) is refused");
  // the contracts of earlier demo sessions are read again: nothing under the contracts folder may lead out of it
  const deep = (plant) => { const d = path.join(TMP, `demo-planted-${++plantedNo}`), c = path.join(d, "contracts"); fs.mkdirSync(path.join(c, "2026-01-01_demo", "_internal"), { recursive: true }); plant(c); return start(d) === "refused" && !fs.existsSync(path.join(d, "provider.json")); };
  ok(!deep(() => {}), "demo folder: a contracts folder with earlier demo contracts of its own is accepted");
  if (CAN.symlink) ok(deep((c) => fs.symlinkSync(path.join(fake, "contracts"), path.join(c, "2026-02-02_real"))) && deep((c) => fs.symlinkSync(fake, path.join(c, "2026-01-01_demo", "_internal", "more"))), "demo folder: a link anywhere under its contracts folder is refused");
  else skip(NO.symlink, "demo folder: a link anywhere under its contracts folder is refused");
  if (CAN.hardlink) ok(deep((c) => fs.linkSync(path.join(fake, "provider.json"), path.join(c, "2026-01-01_demo", "_internal", "values.json"))), "demo folder: a second name of a personal file anywhere under its contracts folder is refused");
  else skip(NO.hardlink, "demo folder: a second name of a personal file anywhere under its contracts folder is refused");
  // the working folder, where builds are staged, must not lead into the personal data either (asked without writing)
  const work = (w) => { try { checkDemo({ SAK_DEMO_DIR: path.join(TMP, "demo-never") }, { personal: fake, working: [w] }); return "accepted"; } catch (e) { return /^demo mode needs its own data folder; the kit's working folder/.test(e.message) ? "refused" : `failed: ${e.message}`; } };
  ok(work(path.join(fake, "staging")) === "refused" && work(path.join(TMP, "staging-of-its-own")) === "accepted" && !fs.existsSync(path.join(TMP, "demo-never")), "demo folder: a working folder inside the personal data is refused");
  if (CAN.symlink) ok(work(link(fake, "link-staging")) === "refused", "demo folder: a working folder that leads into the personal data through a link is refused");
  else skip(NO.symlink, "demo folder: a working folder that leads into the personal data through a link is refused");
  // the two folders the environment may name. SAK_DATA_DIR is personal data, never the demo's: a demo folder in it,
  // or holding it, is refused. SAK_WORK_DIR is honoured (the demo folder is in it), unless it leads into personal data
  {
    const named = path.join(TMP, "Named-Personal"), nwork = path.join(TMP, "named-work");
    fs.mkdirSync(named); fs.writeFileSync(path.join(named, "provider.json"), "real provider");
    const say = (env2, opts = {}) => { try { return checkDemo(env2, opts); } catch (e) { return /^demo mode needs its own data folder; the kit's working folder/.test(e.message) ? "refused: working folder" : /^demo mode needs its own data folder/.test(e.message) ? "refused" : `failed: ${e.message}`; } };
    ok(say({ SAK_DATA_DIR: named, SAK_DEMO_DIR: named }) === "refused" && say({ SAK_DATA_DIR: named, SAK_DEMO_DIR: path.join(named, "demo") }) === "refused" && say({ SAK_DATA_DIR: named, SAK_DEMO_DIR: TMP }) === "refused"
      && say({ SAK_DATA_DIR: named.toUpperCase(), SAK_DEMO_DIR: path.join(named, "x") }) === "refused" && say({ SAK_DATA_DIR: named, SAK_DEMO_DIR: path.join(TMP, "demo-never") }) === path.join(TMP, "demo-never"),
      "demo folder: the folder SAK_DATA_DIR names is personal data, and a demo folder in it or holding it is refused");
    ok(say({ SAK_WORK_DIR: nwork }) === path.join(nwork, "demo") && say({ SAK_DATA_DIR: named, SAK_WORK_DIR: named }) === "refused" && say({ SAK_DATA_DIR: named, SAK_WORK_DIR: path.join(named, "work"), SAK_DEMO_DIR: path.join(TMP, "demo-never") }) === "refused: working folder"
      && say({ SAK_WORK_DIR: path.join(fake, "work"), SAK_DEMO_DIR: path.join(TMP, "demo-never") }, { personal: fake }) === "refused: working folder" && !fs.existsSync(nwork) && !fs.existsSync(path.join(TMP, "demo-never")),
      "demo folder: the working folder SAK_WORK_DIR names holds the demo folder, and is refused when it is in the personal data");
    ok((() => { try { checkDemo({ SAK_DATA_DIR: "relative/folder" }); return false; } catch (e) { return /SAK_DATA_DIR must be the full path/.test(e.message); } })() && (() => { try { checkDemo({ SAK_WORK_DIR: "relative" }); return false; } catch (e) { return /SAK_WORK_DIR must be the full path/.test(e.message); } })(),
      "demo folder: a folder named without its full path stops the demo");
    ok(tree(named) === "provider.json:real provider", "demo folder: … and the named personal folder is as it was");
  }
  {
    // personal data kept somewhere of its own, named file by file: the demo folder may not be the folder that holds
    // it, nor be inside the contracts folder that was named. Asked of checkDemo, and of the form itself
    const own = path.join(TMP, "Own-Files"), ownProv = path.join(own, "provider.json");
    fs.mkdirSync(path.join(own, "contracts"), { recursive: true }); fs.writeFileSync(ownProv, "real provider");
    const say = (env2) => { try { return checkDemo(env2); } catch (e) { return /^demo mode needs its own data folder/.test(e.message) ? "refused" : `failed: ${e.message}`; } };
    ok(say({ SAK_PROVIDER_FILE: ownProv, SAK_DEMO_DIR: own }) === "refused" && say({ SAK_TEMPLATE_FILE: path.join(own, "my-template.json"), SAK_DEMO_DIR: own }) === "refused" && say({ SAK_LEAK_WORDS_FILE: path.join(own, "words.txt"), SAK_DEMO_DIR: own.toUpperCase() }) === "refused"
      && say({ SAK_CONTRACTS: path.join(own, "contracts"), SAK_DEMO_DIR: own }) === "refused" && say({ SAK_CONTRACTS: path.join(own, "contracts"), SAK_DEMO_DIR: path.join(own, "contracts", "demo") }) === "refused"
      && say({ SAK_PROVIDER_FILE: ownProv, SAK_DEMO_DIR: path.join(TMP, "demo-never") }) === path.join(TMP, "demo-never"), "demo folder: a file or folder of personal data named one by one is kept out of: the demo folder may not hold it");
    // … nor may what the environment names be inside the working folder's staging or profile (a contracts folder
    // named like the lock would be cleared away by the demo's first build), nor be the demo's own client file
    const nw = path.join(TMP, "demo-work");
    ok(say({ SAK_WORK_DIR: nw, SAK_CONTRACTS: path.join(nw, "staging", ".lock") }) === "refused" && say({ SAK_WORK_DIR: nw, SAK_PROVIDER_FILE: path.join(nw, "lo-profile", "provider.json") }) === "refused"
      && say({ SAK_WORK_DIR: nw, SAK_DEMO_CLIENT_FILE: path.join(nw, "demo", "client.json") }) === "refused" && say({ SAK_WORK_DIR: nw, SAK_DEMO_CLIENT_FILE: path.join(TMP, "elsewhere", "client.json") }) === path.join(nw, "demo") && !fs.existsSync(nw),
      "demo folder: personal data named inside the working folder's staging or profile, or as the demo's own client file, stops the demo");
    ok(say({ SAK_DEMO_DIR: path.join(KIT, "4_demo") }) === "refused" && say({ SAK_DEMO_DIR: path.join(KIT, "demo-in-kit") }) === "refused" && !fs.existsSync(path.join(KIT, "demo-in-kit")) && !fs.existsSync(path.join(KIT, "4_demo", "contracts")),
      "demo folder: a demo folder inside the kit is refused, and nothing is made there");
    const viaForm = require("child_process").spawnSync(process.execPath, [path.join(KIT, "2_form", "server.js"), "--demo"], { env: { ...env, SAK_PROVIDER_FILE: ownProv, SAK_DEMO_DIR: own, SAK_PORT: String(port + 160) }, encoding: "utf8", timeout: 20000 });
    ok(viaForm.status === 1 && /^demo mode needs its own data folder/.test(viaForm.stderr) && !/token/.test(viaForm.stdout) && tree(own) === "contracts:dir\nprovider.json:real provider",
      `the form does not start as the demo on a folder that holds a provider file named in the environment, and the file is as it was (exit ${viaForm.status})`);
  }
  ok(tree(fake) === fakeBefore, "demo folder: after every refusal the personal folder is as it was");
  // a folder of its own is accepted, also through a link that leads somewhere else, and gets the demo data
  fs.mkdirSync(spare);
  const viaLink = CAN.symlink ? link(spare, "link-spare") : spare;
  if (!CAN.symlink) skip(NO.symlink, "demo folder: a folder of its own is accepted through a link that leads somewhere else");
  const got = (() => { try { return prepareDemo({ SAK_DEMO_DIR: viaLink, SAK_PROVIDER_FILE: path.join(fake, "provider.json"), SAK_CONTRACTS: path.join(fake, "contracts") }, { personal: fake, kit: KIT }); } catch (e) { return { failed: e.message }; } })();
  ok(!got.failed && Object.keys(got).sort().join() === Object.keys(PLACES).sort().join() && Object.entries(PLACES).every(([k, n]) => got[k] === path.join(viaLink, n)) && ["provider", "catalog", "template", "client"].every((n) => fs.readFileSync(path.join(spare, `${n}.json`), "utf8") === fs.readFileSync(path.join(KIT, "4_demo", `demo-${n}.json`), "utf8"))
    && fs.statSync(path.join(spare, "contracts")).isDirectory() && tree(fake) === fakeBefore, `demo folder: a folder of its own gets the demo data, and every place is in it ${JSON.stringify(got.failed || "")}`);
  // the form itself, started as the demo on a personal folder (a made-up home, so that the real one is not involved):
  // the usual folder, a folder inside it, and a folder named by SAK_DATA_DIR
  const home = path.join(TMP, "home"), hd = paths.defaultData(home), hn = path.join(TMP, "home-named");
  for (const p of [hd, hn]) { fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(path.join(p, "provider.json"), "real provider"); }
  const { spawnSync } = require("child_process");
  const formOn = (d, more = {}, args = ["--demo"]) => spawnSync(process.execPath, [path.join(KIT, "2_form", "server.js"), ...args], { env: { ...env, ...HOME_AS(home), SAK_DEMO_DIR: d, SAK_PORT: String(port + 150), ...more }, encoding: "utf8", timeout: 20000 });
  const refusedDemo = (g) => g.status === 1 && /^demo mode needs its own data folder/.test(g.stderr) && !/token/.test(g.stdout);
  const g1 = formOn(hd), g3 = formOn(path.join(hd, "demo")), g4 = formOn(hn, { SAK_DATA_DIR: hn }), g5 = formOn(path.join(TMP, "demo-never"), { SAK_DATA_DIR: hn, SAK_WORK_DIR: path.join(hn, "work") });
  ok([g1, g3, g4, g5].every(refusedDemo) && [hd, hn].every((p) => tree(p) === "provider.json:real provider"), `the form does not start as the demo on a personal folder: the usual one, a folder inside it, a named one, or with its working folder in one (exit ${[g1, g3, g4, g5].map((g) => g.status)})`);
  if (CAN.symlink) { const g2 = formOn(link(hd, "link-home")); ok(refusedDemo(g2) && tree(hd) === "provider.json:real provider", `the form does not start as the demo on a personal folder reached through a link (exit ${g2.status})`); }
  else skip(NO.symlink, "the form does not start as the demo on a personal folder reached through a link");
  // only the argument starts the demo, and nothing else is accepted on the command line: a mistyped --demo must not
  // open the form on the real data
  const typo = formOn(path.join(TMP, "demo-never"), {}, ["--demos"]), extra = formOn(path.join(TMP, "demo-never"), {}, ["--demo", "x"]);
  ok([typo, extra].every((g) => g.status === 2 && /usage: server\.js \[--demo\]/.test(g.stderr) && !/token/.test(g.stdout)) && !fs.existsSync(path.join(TMP, "demo-never")), `the form refuses an argument it does not know, before anything is read or made (exit ${typo.status}, ${extra.status})`);
  // A changed HOME does not take the account's own personal folders off the list. Asked of checkDemo, which only
  // decides and writes nothing: this is the one place where the tests name the real personal folders.
  const own = require("os").userInfo().homedir, account = [paths.defaultData(own)];
  const ask = `const { checkDemo } = require(${JSON.stringify(path.join(KIT, "2_form", "demo.js"))}); for (const d of process.argv.slice(1)) { try { checkDemo({ SAK_DEMO_DIR: d }); console.log("accepted"); } catch (e) { console.log(/^demo mode needs its own data folder/.test(e.message) ? "refused" : "failed"); } }`;
  const asked = spawnSync(process.execPath, ["-e", ask, account[0], path.join(account[0], "contracts", "x"), hd, path.join(hd, "x"), path.join(TMP, "demo-elsewhere")], { env: { ...env, ...HOME_AS(home) }, encoding: "utf8", timeout: 20000 });
  ok(asked.stdout.trim().split(/\r?\n/).join() === "refused,refused,refused,refused,accepted" && !fs.existsSync(path.join(TMP, "demo-elsewhere")), `demo folder: with the home folder changed, the account's own personal folders are still refused, and so are those under the new home (${asked.stdout.trim().split(/\r?\n/).join()})`);
  // the launchers: the demo ones pass --demo, the others pass nothing, on every system
  const launcher = (n) => fs.readFileSync(path.join(KIT, "2_form", n), "utf8");
  ok(["start.command", "start.bat"].every((n) => !/--demo/.test(launcher(n).replace(/^\s*(#|rem\b).*$/gm, "")) && /server\.js"\s*$/m.test(launcher(n))) && ["start-demo.command", "start-demo.bat"].every((n) => /server\.js" --demo\s*$/m.test(launcher(n)))
    && ["start.bat", "start-demo.bat"].every((n) => /\r\n/.test(launcher(n)) && !/[^\r]\n/.test(launcher(n))) && ["start.command", "start-demo.command"].every((n) => !/\r/.test(launcher(n)) && /^#!\/bin\/sh\n/.test(launcher(n))),
    "the launchers: only the demo ones start the demo; .bat files have Windows line ends, .command files are plain sh");
  if (CAN.modes) ok(["start.command", "start-demo.command"].every((n) => fs.statSync(path.join(KIT, "2_form", n)).mode & 0o100), "the launchers: the .command files can be started by a double click (executable)");
  else skip(NO.modes, "the launchers: the .command files can be started by a double click (executable)");
}

// The guide (guide.html): one file with no link to the outside; its table of fields and its example lines come from the
// form's own definitions and the demo data, and every label, button and message it quotes exists in the form.
function guideTests() {
  const file = path.join(KIT, "guide.html");
  let html = fs.readFileSync(file, "utf8");
  const J = (p) => JSON.parse(fs.readFileSync(path.join(KIT, p), "utf8"));
  const DEFS = J("1_templates/fields.json"), prov = J("4_demo/demo-provider.json"), cli = J("4_demo/demo-client.json"), cat = J("4_demo/demo-catalog.json").items, tpl = J("4_demo/demo-template.json").values;
  const demo = { ...tpl, ...prov, ...cli };
  const shown = (f) => { const v = demo[f.key]; return v == null ? "" : typeof v === "object" ? `${v.el} / ${v.en}` : f.options ? f.options.find((o) => o.id === v).el : v; };
  const cents = (s) => Math.round(Number(String(s).replace(/\./g, "").replace(",", ".")) * 100);
  const lastTyped = tpl.services.map((l) => !!l.pentest).lastIndexOf(true);
  const lines = tpl.services.flatMap((l, i) => [{ name: l.name.el, unit: l.unit, qty: Number(l.qty), price: cents(l.price), ...(l.pentest ? { pt: l.pentest, on: true } : {}) },
    ...(i === lastTyped ? cat.filter((x) => x.pentest && !tpl.services.some((s) => s.pentest === x.pentest)).map((x) => ({ name: x.name.el, unit: x.unit, qty: 1, price: cents(x.price), pt: x.pentest, on: false })) : [])]);
  const form = {
    groups: Object.fromEntries(DEFS.groups.map((g) => [g.id, g.label])),
    fields: DEFS.fields.filter((f) => !f.computed && f.type !== "services").map((f) => ({ k: f.key, g: f.group, l: f.label, t: f.type, ex: shown(f), ...(f.only ? { o: f.only } : {}) })),
    lines,
  };
  const block = `/*FORM-START*/${JSON.stringify(form)}/*FORM-END*/`, re = /\/\*FORM-START\*\/[\s\S]*?\/\*FORM-END\*\//;
  if (process.env.SAK_WRITE_GUIDE) { html = html.replace(re, () => block); fs.writeFileSync(file, html); }
  ok(!block.includes("</") && (html.match(re) || [""])[0] === block, "guide: its fields, groups and example lines equal the form's definitions and the demo data (SAK_WRITE_GUIDE=1 writes them again)");
  const money = (c) => String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + String(c % 100).padStart(2, "0");
  const fee = lines.filter((l) => l.on !== false).reduce((a, l) => a + l.qty * l.price, 0);
  ok(html.includes(`ορίζεται σε ${money(fee)} €`) && cat.every((x) => html.includes(`<td>${x.name.el}</td>`) && html.includes(`<td class="r">${x.price}</td>`)), "guide: the fee it shows and its catalog table are the demo's");
  // the rule its simulator uses for equal instalments (the fee and the VAT both divide to the cent) is the form's rule
  const vat = fee * Number(tpl.vat_rate) / 100, byRule = [], byForm = [];
  for (let n = 2; n <= 11; n++) {
    if (fee % n === 0 && vat % n === 0) byRule.push(n);
    const r = validate({ ...demo, mode: "instalments", n_inst: String(n), contract_no: "2027-001", sign_date: localToday(), start_date: "2031-01-01" }, true);
    if (!r.errors.length) byForm.push(n); else if (!/δόσεις δεν βγαίνουν ίσες/.test(JSON.stringify(r.errors))) byForm.push(`${n}: ${JSON.stringify(r.errors)}`);
  }
  ok(byRule.length > 2 && byRule.length < 10 && JSON.stringify(byRule) === JSON.stringify(byForm) && /net % n === 0 && vat % n === 0/.test(html), `guide: the instalment counts its simulator allows are the ones the form accepts (${byRule} / ${byForm})`);
  // what the mock forms type: values of the demo's provider and client, nothing else
  const values = new Set(Object.values({ ...prov, ...cli }).flatMap((v) => (typeof v === "object" ? [v.el, v.en] : [v])));
  const typed = [...html.matchAll(/data-tw="([^"]*)"/g)].map((m) => m[1]);
  ok(typed.length > 10 && typed.every((t) => values.has(t)), `guide: the mock forms type only values of the demo's provider and client ${JSON.stringify(typed.filter((t) => !values.has(t)))}`);
  // Text the guide quotes from the form. The texts of the form are taken apart where a text ends in its source: a tag
  // of the page, a quote mark of a program, a value put into a message (${…}), a field definition.
  //   class "ui":       a whole label, button or message: equal to one text of the form, from its first to its last letter
  //   class "ui part":  a piece of a message the form puts together: at least 10 characters inside one text of the form
  const strings = (o) => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strings) : []);
  const norm = (s) => s.replace(/&amp;/g, "&").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
  const sources = ["2_form/index.html", "2_form/server.js", "3_build/fill.js", "3_build/make_contract.js", "3_build/build_contract.js"].map((p) => fs.readFileSync(path.join(KIT, p), "utf8"));
  const texts = [...new Set([...sources.flatMap((s) => s.split(/["'`<>]|\$\{|\}/)), ...strings(DEFS)].map(norm).filter(Boolean))], whole = new Set(texts);
  const quoted = [...html.matchAll(/<(\w+) class="((?:[^"]* )?ui(?: [^"]*)?)"[^>]*>([^<]*)<\/\1>/g)].map((m) => ({ part: /(?:^| )part(?: |$)/.test(m[2]), text: norm(m[3]) }));
  const known = (q) => (q.part ? q.text.length >= 10 && texts.some((t) => t.includes(q.text)) : whole.has(q.text));
  const unknown = [...new Set(quoted.filter((q) => !known(q)).map((q) => `${q.part ? "part: " : ""}${q.text}`))];
  ok(quoted.length > 60 && quoted.every((q) => q.text) && !unknown.length, `guide: every label, button and message it quotes is in the form, whole or marked as a piece (${quoted.length} quoted, ${quoted.filter((q) => q.part).length} pieces)${unknown.length ? ": " + JSON.stringify(unknown) : ""}`);
  // the check itself: a piece of a label is not a label, and a short piece is not a piece
  ok(whole.has("Δημιουργία τελικού") && !whole.has("Δημιουργία") && !whole.has("τελικού") && !known({ part: true, text: "τελικού" }) && known({ part: true, text: "άλλη δημιουργία σύμβασης" }) && !known({ part: false, text: "άλλη δημιουργία σύμβασης" }),
    "guide: a piece of a label does not pass as the label, nor a short piece as a piece");
  // the launchers and the address it names exist; nothing is loaded from outside the file
  const server = fs.readFileSync(path.join(KIT, "2_form", "server.js"), "utf8");
  const scripts = JSON.parse(fs.readFileSync(path.join(KIT, "package.json"), "utf8")).scripts;
  ok(["2_form/start.command", "2_form/start-demo.command", "2_form/start.bat", "2_form/start-demo.bat", "README.md"].every((p) => html.includes(`<code>${p}</code>`) && fs.existsSync(path.join(KIT, p))) && html.includes("http://127.0.0.1:8765/") && /\b8765\b/.test(server)
    && html.includes("<code>npm start</code>") && html.includes("<code>npm run demo</code>") && scripts.start === "node 2_form/server.js" && scripts.demo === "node 2_form/server.js --demo", "guide: the launchers of each system, the README and the address it names exist");
  const outside = html.replace(/http:\/\/127\.0\.0\.1:8765\//g, "").match(/https?:\/\/|<link\b|<img\b|<iframe\b|\bsrc=|@import|url\(|<script[^>]+src/gi) || [];
  ok(!outside.length, `guide: one file, nothing loaded from outside ${JSON.stringify(outside)}`);
}

// what a folder holds, as one text: names, the contents of files, and which entries are links
const treeOf = (d) => fs.readdirSync(d, { recursive: true }).map(String).sort().map((n) => { const p = path.join(d, n), st = fs.lstatSync(p); return n + ":" + (st.isFile() ? fs.readFileSync(p, "utf8") : st.isSymbolicLink() ? "link" : "dir"); }).join("\n");
// waits until a form the tests started says where it listens: its token, its port and what it printed
const started = (child, what) => new Promise((resolve, reject) => {
  let out = "", err = "";
  const timer = setTimeout(() => reject(new Error(what + " did not start: " + (out + err).slice(0, 300))), 20000);
  child.stderr.on("data", (c) => { err += c; });
  child.on("exit", (code) => { clearTimeout(timer); reject(new Error(what + " stopped (exit " + code + "): " + (out + err).slice(0, 300))); });
  child.stdout.on("data", (c) => { out += c; const m = out.match(/token ([0-9a-f]{48})/), u = out.match(/http:\/\/127\.0\.0\.1:(\d+)\//); if (m && u) { clearTimeout(timer); resolve({ token: m[1], port: Number(u[1]), text: () => out }); } });
});

// Where the kit keeps things, and the programs it finds: the same rules on every system.
function placesTests() {
  const os = require("os"), h = path.join(TMP, "someone"), abs = path.join(TMP, "named folder");
  const refused = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };
  ok(paths.defaultData(h) === path.join(h, "service-contract-data") && paths.defaultWork(h, "win32") === path.join(h, "AppData", "Local", "service-contract-kit")
    && paths.defaultWork(h, "darwin") === path.join(h, "Library", "Caches", "service-contract-kit") && paths.defaultWork(h, "linux") === path.join(h, ".cache", "service-contract-kit"),
    "places: personal data and the working folder are under the user's home folder, by the custom of each system");
  ok(paths.dataDir({}) === paths.defaultData(os.homedir()) && paths.workDir({}) === paths.defaultWork(os.homedir()) && paths.dataDir({ SAK_DATA_DIR: abs }) === abs && paths.workDir({ SAK_WORK_DIR: abs }) === abs
    && !paths.within(paths.dataDir({}), KIT) && !paths.within(paths.workDir({}), KIT), "places: a folder named in the environment is used, and without one neither folder is in the kit");
  ok(refused(() => paths.dataDir({ SAK_DATA_DIR: "data" }), /^SAK_DATA_DIR must be the full path/) && refused(() => paths.workDir({ SAK_WORK_DIR: path.join("some", "where") }), /^SAK_WORK_DIR must be the full path/)
    && refused(() => paths.protectedData({ SAK_DATA_DIR: "." }), /^SAK_DATA_DIR must be the full path/), "places: a folder named without its full path is refused");
  // the usual folder of each home folder and a named folder are the personal data to keep out of, and nothing else
  // is: the kit knows no other folder of any computer
  const prot = paths.protectedData({}), protNamed = paths.protectedData({ SAK_DATA_DIR: abs });
  ok(paths.homes().every((x) => prot.includes(paths.defaultData(x))) && prot.length === new Set(paths.homes().map((x) => paths.defaultData(x))).size && protNamed.includes(abs) && protNamed.length === prot.length + 1 && !prot.includes(abs),
    "places: the usual folder and a named folder are the personal data, and the kit knows no other folder of any computer");
  ok(refused(() => paths.readyData({ SAK_DATA_DIR: path.join(TMP, "no such folder") }), /^SAK_DATA_DIR names a folder that is not there/) && !fs.existsSync(path.join(TMP, "no such folder"))
    && refused(() => paths.readyData({ SAK_DATA_DIR: path.join(KIT, "4_demo") }), /cannot be inside the kit/) && !fs.existsSync(path.join(KIT, "4_demo", "contracts")), "places: a named data folder that is not there, or is inside the kit, is refused and nothing is made");
  ok(paths.within(path.join(abs, "x"), abs) && paths.within(abs.toUpperCase(), abs) && !paths.within(abs + "-2", abs) && !paths.within(path.dirname(abs), abs), "places: inside or not, whatever the capitals");
  // a full path means the same folder from wherever the kit is started: on Windows that takes a drive, or a server and share
  ok(["C:\\data", "c:/data", "\\\\server\\share\\data", "//server/share/data"].every((v) => paths.fullPath(v, "win32")) && ["\\data", "/data", "C:data", "data", ".\\data", "\\\\server", ""].every((v) => !paths.fullPath(v, "win32"))
    && ["/data", "/"].every((v) => paths.fullPath(v, "linux") && paths.fullPath(v, "darwin")) && ["data", "./data", "~/data", "C:\\data", ""].every((v) => !paths.fullPath(v, "linux")),
    "places: what counts as a full path on each system (on Windows, not a path without its drive)");
  // nothing personal, and nothing made while working, is kept in the kit: as written, and as a link really leads
  ok(refused(() => paths.checkWork({ SAK_WORK_DIR: path.join(KIT, "work") }), /^the working folder cannot be inside the kit/) && refused(() => paths.outsideKit(path.join(KIT, "4_demo", "demo-" + "provider.json"), "the provider file"), /^the provider file cannot be inside the kit/)
    && paths.outsideKit(abs, "x") === abs && paths.checkWork({ SAK_WORK_DIR: abs }) === abs, "places: the working folder and every file of personal data are refused inside the kit");
  if (CAN.symlink) {
    const into = path.join(TMP, "link-into-kit"); fs.symlinkSync(path.join(KIT, "4_demo"), into);
    ok(refused(() => paths.checkData({ SAK_DATA_DIR: into }), /^the personal data folder cannot be inside the kit/) && refused(() => paths.readyData({ SAK_DATA_DIR: into }), /cannot be inside the kit/) && refused(() => paths.checkWork({ SAK_WORK_DIR: path.join(into, "work") }), /cannot be inside the kit/)
      && refused(() => paths.outsideKit(path.join(into, "x.json"), "a file"), /cannot be inside the kit/) && !fs.existsSync(path.join(KIT, "4_demo", "contracts")) && !fs.existsSync(path.join(KIT, "4_demo", "work")), "places: a folder outside the kit that is a link into it is refused as well, and nothing is made");
  } else skip(NO.symlink, "places: a folder outside the kit that is a link into it is refused as well, and nothing is made");
  // nothing personal inside the two trees of the working folder that the kit empties as it works (a contracts
  // folder named like the lock would be cleared away as a lock left behind); the demo's folder beside them is another matter
  const w = path.join(TMP, "a-work");
  ok(refused(() => paths.outsideScratch(path.join(w, "staging", ".lock"), "the contracts folder", { SAK_WORK_DIR: w }), /^the contracts folder cannot be inside the kit's working folder/) && refused(() => paths.outsideScratch(path.join(w, "LO-PROFILE", "x"), "a file", { SAK_WORK_DIR: w }), /working folder/)
    && refused(() => paths.checkData({ SAK_DATA_DIR: path.join(w, "staging"), SAK_WORK_DIR: w }), /^the personal data folder cannot be inside the kit's working folder/) && paths.outsideScratch(path.join(w, "demo", "contracts"), "x", { SAK_WORK_DIR: w }) === path.join(w, "demo", "contracts")
    && paths.outsideScratch(path.join(w, "staging-2"), "x", { SAK_WORK_DIR: w }) === path.join(w, "staging-2") && !fs.existsSync(w), "places: nothing personal inside the working folder's staging or profile, where it would be cleared away");
  if (CAN.symlink) {
    // a working folder outside the kit whose staging is a link into it; a data folder whose contracts folder is one
    const w2 = path.join(TMP, "work-linked"), d2 = path.join(TMP, "data-linked"), target = path.join(KIT, "4_demo"), was = fs.statSync(target).mode;
    fs.mkdirSync(w2); fs.symlinkSync(target, path.join(w2, "staging")); fs.mkdirSync(d2); fs.symlinkSync(target, path.join(d2, "contracts"));
    ok(refused(() => paths.checkWork({ SAK_WORK_DIR: w2 }), /^the working folder cannot be inside the kit/) && refused(() => paths.readyData({ SAK_DATA_DIR: d2 }), /^the contracts folder cannot be inside the kit/) && fs.statSync(target).mode === was,
      "places: a working folder whose staging, or a data folder whose contracts folder, is a link into the kit is refused before anything there is changed");
  } else skip(NO.symlink, "places: a working folder whose staging, or a data folder whose contracts folder, is a link into the kit is refused before anything there is changed");
  // the places named one by one are personal data too
  const one = { SAK_PROVIDER_FILE: path.join(abs, "p.json"), SAK_CONTRACTS: path.join(abs, "c"), SAK_LEAK_WORDS_FILE: path.join(TMP, "w.txt"), SAK_DEMO_CLIENT_FILE: path.join(abs, "cl.json") };
  ok(paths.namedPlaces({}).length === 0 && paths.namedPlaces(one).sort().join() === Object.values(one).sort().join() && Object.values(one).every((p) => paths.protectedPlaces(one).includes(p)) && paths.protectedData({}).every((p) => paths.protectedPlaces(one).includes(p))
    && !paths.protectedData(one).some((p) => Object.values(one).includes(p)), "places: a file or folder named one by one is among what the demo keeps out of");
  // the programs: found, and asked in a way that works with any folder name
  const arg = tools.profileArg(path.join(TMP, "προφίλ με κενό"));
  ok(/^-env:UserInstallation=file:\/\/\/[^ \\]+$/.test(arg) && arg.includes("%20") && !/[α-ω]/.test(arg), "programs: LibreOffice gets its profile folder as a file address, whatever the folder is called");
  ok(/^3\.\d+$/.test(PY.version) && PY.args.includes("-I") && PY.args.includes("utf8") && fs.statSync(tools.soffice()).isFile() && !tools.missing().length, "programs: Python 3 and LibreOffice are found on this system");
  ok(["docx", "marked", "jszip"].every((n) => { try { return !!tools.lib(n); } catch (e) { return false; } }), "programs: the kit's three libraries load from where they were installed");
  // the libraries: only what package.json names, each from the npm registry with its checksum, none that runs
  // a program of its own when it is installed
  const lock = JSON.parse(fs.readFileSync(path.join(KIT, "package-lock.json"), "utf8")), pkg = JSON.parse(fs.readFileSync(path.join(KIT, "package.json"), "utf8"));
  const libs = Object.entries(lock.packages || {}).filter(([k]) => k);
  ok(lock.lockfileVersion >= 2 && libs.length >= 3 && libs.every(([k, p]) => k.startsWith("node_modules/") && /^https:\/\/registry\.npmjs\.org\//.test(p.resolved || "") && /^sha512-/.test(p.integrity || "") && !p.hasInstallScript && !p.dev),
    "libraries: every one in package-lock.json comes from the npm registry with its checksum (" + libs.length + "), and none runs anything when installed");
  ok(Object.keys(pkg.dependencies).sort().join() === "docx,jszip,marked" && !pkg.devDependencies && Object.keys(pkg.dependencies).every((n) => lock.packages["node_modules/" + n] && lock.packages[""].dependencies[n] === pkg.dependencies[n]),
    "libraries: package.json and package-lock.json name the same three");
}

// A copy of the kit shows nobody's details. On a computer that has such data in a folder somewhere else (a made-up
// home folder here), the plain launcher does not read it and does not know of it: the form works in a new, empty
// folder under the home folder. Data kept elsewhere is read only when its folder is named.
async function plainCopyTests() {
  const { spawnSync } = require("child_process");
  const home = path.join(TMP, "home-plain"), old = path.join(home, "Documents", "contract-data"), now = paths.defaultData(home), shownAs = (p) => "~" + p.slice(home.length);
  const F = { prov: "provider" + ".json", cat: "catalog" + ".json", tpl: "template" + ".json", vals: "values" + ".json", words: "leak-words" + ".txt" };
  fs.mkdirSync(path.join(old, "contracts", "2026-01-01_qqtheirclient", "_internal"), { recursive: true });
  fs.writeFileSync(path.join(old, F.prov), JSON.stringify({ prov_trade: "QQREAL PROVIDER", prov_afm: "111111111", prov_contact_email: "owner@qqreal.example" }));
  fs.writeFileSync(path.join(old, F.cat), JSON.stringify({ items: [{ name: { el: "QQREAL ΥΠΗΡΕΣΙΑ", en: "QQREAL SERVICE" }, cat: "hosting", unit: "once", price: "1.111,00" }] }));
  fs.writeFileSync(path.join(old, F.tpl), JSON.stringify({ example: false, values: { res_vcpu: "QQREAL" } }));
  fs.writeFileSync(path.join(old, F.words), "qqrealword\n");
  fs.writeFileSync(path.join(old, "contracts", "2026-01-01_qqtheirclient", "_internal", F.vals), JSON.stringify({ contract_no: "2026-777", cli_afm: "987654324", cli_name: "QQREAL CLIENT" }));
  const before = treeOf(old);
  const env = { ...process.env, ...HOME_AS(home), SAK_PORT: String(20100 + Math.floor(Math.random() * 400)), SAK_NO_OPEN: "1", SAK_PRINT_TOKEN: "1" };
  for (const k of ["SAK_DATA_DIR", "SAK_CONTRACTS", "SAK_PROVIDER_FILE", "SAK_CATALOG_FILE", "SAK_TEMPLATE_FILE", "SAK_LEAK_WORDS_FILE"]) delete env[k];
  const session = async (child, fn) => {
    let s = null;
    try {
      s = await started(child, "the form");
      const base = "http://127.0.0.1:" + s.port, H = { "X-Token": s.token };
      return await fn({ printed: s.text, get: async (u) => (await fetch(base + u, { headers: H })).text(),
        post: async (u, body) => (await fetch(base + u, { method: "POST", headers: { ...H, "Content-Type": "application/json", Origin: base }, body: JSON.stringify(body) })).json() });
    } finally { ok(s ? await gone(child, s.port) : await stop(child), "plain copy: the form the tests started is stopped, with what it started itself"); }
  };
  // 1. the plain launcher of this system
  await session(launch("start", env), async ({ get, post, printed }) => {
    const info = await get("/api/info"), answers = [info, await get("/api/provider"), await get("/api/catalog"), await get("/api/template"), await get("/api/contracts"), await get("/api/suggest?year=2026")];
    const I = JSON.parse(info);
    ok(I.demo === false && I.provider === shownAs(path.join(now, F.prov)) && I.catalog === shownAs(path.join(now, F.cat)) && I.template === shownAs(path.join(now, F.tpl)) && I.contracts === shownAs(path.join(now, "contracts"))
      && printed().includes("Τα δεδομένα σας: " + now), "plain copy: the form works in its own folder under the home folder, and says so (" + I.provider + ")");
    ok(answers[1] === "{}" && answers[4] === "[]" && JSON.parse(answers[5]).contract_no === "2026-001", "plain copy: the form opens with no provider details, no contracts and the first contract number");
    ok(!answers.some((a) => /QQREAL|qqreal|111111111|2026-777|qqtheirclient/.test(a)), "plain copy: nothing of a data folder kept elsewhere is in anything the form answers");
    ok(Array.isArray(I.notes) && !I.notes.some((n) => n.includes(shownAs(old)) || n.includes("SAK_DATA_DIR")) && !printed().includes(old), "plain copy: the form names no other data folder of this computer, on the page or in the terminal");
    ok(fs.readdirSync(now).join() === "contracts" && treeOf(old) === before, "plain copy: the new folder starts empty, and the folder kept elsewhere is as it was");
    if (CAN.modes) ok((fs.statSync(now).mode & 0o777) === 0o700 && (fs.statSync(path.join(now, "contracts")).mode & 0o777) === 0o700, "plain copy: the new data folder is the user's alone");
    else skip(NO.modes, "plain copy: the new data folder is the user's alone");
    // what is typed and saved goes to the new folder
    const mine = JSON.parse(fs.readFileSync(path.join(KIT, "4_demo", "demo-" + F.prov), "utf8"));
    // (a link with the name of the copy a save makes first is in the way: it must be replaced, not written through)
    const caught = path.join(home, "caught-new.json"), caughtBak = path.join(home, "caught-bak.json");
    if (CAN.symlink) fs.symlinkSync(caught, path.join(now, F.prov + ".new"));
    const saved = await post("/api/provider", mine);
    ok(saved.ok && JSON.parse(fs.readFileSync(path.join(now, F.prov), "utf8")).prov_trade === mine.prov_trade && mode600(path.join(now, F.prov)) && treeOf(old) === before, "plain copy: a save goes to the new folder, and the folder kept elsewhere is as it was");
    if (CAN.symlink) {
      fs.symlinkSync(caughtBak, path.join(now, F.prov + ".bak"));
      const again = await post("/api/provider", { ...mine, prov_contact_name: "Δεύτερη Αποθήκευση" });
      const bak = path.join(now, F.prov + ".bak");
      ok(again.ok && !fs.existsSync(caught) && !fs.existsSync(caughtBak) && fs.lstatSync(path.join(now, F.prov)).isFile() && fs.lstatSync(bak).isFile() && JSON.parse(fs.readFileSync(bak, "utf8")).prov_contact_name === mine.prov_contact_name
        && !fs.existsSync(path.join(now, F.prov + ".new")), "saving: a link that has the name of a copy the save makes (.new, .bak) is replaced by a file of its own, and nothing is written where the link led");
    } else skip(NO.symlink, "saving: a link that has the name of a copy the save makes (.new, .bak) is replaced by a file of its own, and nothing is written where the link led");
  });
  // 2. a folder kept elsewhere is read when it is named, and only then
  await session(mine(spawn(process.execPath, [path.join(KIT, "2_form", "server.js")], { env: { ...env, SAK_DATA_DIR: old } })), async ({ get, printed }) => {
    const I = JSON.parse(await get("/api/info")), p = JSON.parse(await get("/api/provider"));
    ok(p.prov_trade === "QQREAL PROVIDER" && JSON.parse(await get("/api/suggest?year=2026")).contract_no === "2026-778" && I.provider === shownAs(path.join(old, F.prov)) && !I.notes.some((n) => n.includes(shownAs(old)))
      && printed().includes("Τα δεδομένα σας: " + old) && treeOf(old) === before, "named folder: with SAK_DATA_DIR the form works on that folder, its provider and its contract numbers");
  });
  // 3. a data folder named wrongly stops the form before anything is made
  const formEnv = (more, args = [path.join(KIT, "2_form", "server.js")]) => spawnSync(process.execPath, args, { env: { ...env, ...more }, encoding: "utf8", timeout: 20000 });
  const formWith = (dir) => formEnv({ SAK_DATA_DIR: dir });
  // whatever names it, a file or folder of personal data inside the kit stops the form: a save there would go out
  // with the next copy of the kit. So does a working folder inside the kit
  const seedFile = path.join(KIT, "4_demo", "demo-" + F.prov), seed = fs.readFileSync(seedFile, "utf8");
  const k1 = formEnv({ SAK_PROVIDER_FILE: seedFile }), k2 = formEnv({ SAK_CONTRACTS: path.join(KIT, "contracts") }), k3 = formEnv({ SAK_WORK_DIR: path.join(KIT, "work") }), k4 = formEnv({ SAK_WORK_DIR: path.join(KIT, "work") }, [path.join(KIT, "2_form", "server.js"), "--demo"]);
  ok(k1.status === 1 && /^the provider file cannot be inside the kit/.test(k1.stderr) && k2.status === 1 && /^the contracts folder cannot be inside the kit/.test(k2.stderr) && [k3, k4].every((g) => g.status === 1 && /^the working folder cannot be inside the kit/.test(g.stderr))
    && ![k1, k2, k3, k4].some((g) => /token/.test(g.stdout)) && fs.readFileSync(seedFile, "utf8") === seed && !fs.existsSync(path.join(KIT, "contracts")) && !fs.existsSync(path.join(KIT, "work")),
    "places: a provider file, a contracts folder or a working folder inside the kit stops the form, and the kit is as it was (exit " + [k1, k2, k3, k4].map((g) => g.status) + ")");
  const W = path.join(home, "work-of-its-own"), k5 = formEnv({ SAK_WORK_DIR: W, SAK_CONTRACTS: path.join(W, "staging", ".lock") }), k6 = formEnv({ SAK_WORK_DIR: W, SAK_DATA_DIR: path.join(W, "lo-profile") });
  ok(k5.status === 1 && /^the contracts folder cannot be inside the kit's working folder/.test(k5.stderr) && k6.status === 1 && /^the personal data folder cannot be inside the kit's working folder/.test(k6.stderr) && ![k5, k6].some((g) => /token/.test(g.stdout)) && !fs.existsSync(W),
    "places: a contracts folder or a data folder inside the working folder's staging or profile stops the form (exit " + [k5.status, k6.status] + ")");
  // the tests themselves keep the same rule before they run anything
  const pre = formEnv({ SAK_WORK_DIR: W, SAK_DATA_DIR: path.join(W, "staging", ".lock") }, [path.join(HERE, "run_tests.js"), "--quick"]);
  ok(pre.status === 1 && /cannot be inside the kit's working folder[^\n]*: nothing was run/.test(pre.stderr) && !pre.stdout.trim() && !fs.existsSync(W), "tests: they run nothing when personal data is named inside the working folder's staging (exit " + pre.status + ")");
  if (CAN.symlink) {
    // a provider file that is a link leading out of a folder which is itself (through a link) the working folder's
    // staging: the file passes, the folder it is in does not, because the copies of a save are made there
    const W2 = path.join(home, "work-with-a-way-in"), alias = path.join(home, "alias"), kept = path.join(home, "kept-elsewhere.json");
    fs.mkdirSync(path.join(W2, "staging"), { recursive: true }); fs.writeFileSync(kept, "{}");
    fs.symlinkSync(path.join(W2, "staging"), alias); fs.symlinkSync(kept, path.join(W2, "staging", "linked-out.json"));
    // (the same when the contracts folder is given the very same name: a file stays a file)
    const k7 = formEnv({ SAK_WORK_DIR: W2, SAK_PROVIDER_FILE: path.join(alias, "linked-out.json") }), k8 = formEnv({ SAK_WORK_DIR: W2, SAK_PROVIDER_FILE: path.join(alias, "linked-out.json"), SAK_CONTRACTS: path.join(alias, "linked-out.json") });
    ok([k7, k8].every((g) => g.status === 1 && /^the provider file cannot be inside the kit's working folder/.test(g.stderr) && !/token/.test(g.stdout)) && fs.readFileSync(kept, "utf8") === "{}" && fs.readdirSync(path.join(W2, "staging")).join() === "linked-out.json",
      "places: a file that leads out of a folder inside the working folder's staging is refused for the folder it is in (exit " + k7.status + ")");
  } else skip(NO.symlink, "places: a file that leads out of a folder inside the working folder's staging is refused for the folder it is in");
  // the command line checks the same: a mistyped data folder is not made because another contracts folder was named
  const valuesFile = path.join(TMP, "cli-" + F.vals); fs.writeFileSync(valuesFile, JSON.stringify(SAMPLE));
  const cli = (more) => formEnv(more, [path.join(BUILD, "make_contract.js"), valuesFile]);
  const c1 = cli({ SAK_DATA_DIR: path.join(home, "typo-data"), SAK_CONTRACTS: path.join(home, "typo-data", "contracts") }), c2 = cli({ SAK_CONTRACTS: path.join(KIT, "contracts") }), c3 = cli({ SAK_WORK_DIR: path.join(KIT, "work") });
  ok(c1.status === 1 && /SAK_DATA_DIR names a folder that is not there/.test(c1.stderr) && !fs.existsSync(path.join(home, "typo-data")) && c2.status === 1 && /the contracts folder cannot be inside the kit/.test(c2.stderr) && c3.status === 1 && /the working folder cannot be inside the kit/.test(c3.stderr)
    && !fs.existsSync(path.join(KIT, "contracts")) && !fs.existsSync(path.join(KIT, "work")), "command line: a data folder that is not there, or a place inside the kit, stops the build before anything is made (exit " + [c1.status, c2.status, c3.status] + ")");
  const typo = formWith(path.join(home, "no-such-data")), rel = formWith("data"), inKit = formWith(path.join(KIT, "4_demo"));
  ok(typo.status === 1 && /SAK_DATA_DIR names a folder that is not there/.test(typo.stderr) && !fs.existsSync(path.join(home, "no-such-data")) && rel.status === 1 && /SAK_DATA_DIR must be the full path/.test(rel.stderr)
    && inKit.status === 1 && /cannot be inside the kit/.test(inKit.stderr) && ![typo, rel, inKit].some((g) => /token/.test(g.stdout)) && !fs.existsSync(path.join(KIT, "4_demo", "contracts")),
    "named folder: one that is not there, is not a full path or is inside the kit stops the form (exit " + [typo.status, rel.status, inKit.status] + ")");
}

// Publishing: a folder that already has the name a new contract would get is never replaced and nothing is put into
// it, whether it holds something or is empty. The new contract takes the next free name. Returns the folders it added.
function publishTests() {
  const { slugOf } = require(path.join(BUILD, "make_contract.js"));
  const C = process.env.SAK_CONTRACTS, vals = { ...SAMPLE, mode: "lump", n_inst: undefined, cli_name: "TAKEN NAME S.A." };
  // (the sample is signed today, and the day is written year first, as in the folder's name)
  const base = SAMPLE.sign_date + "_" + slugOf(vals.cli_name) + "_draft";
  if (!/^\d{4}-\d{2}-\d{2}_taken-name-s-a_draft$/.test(base)) { ok(false, "publishing: the name the test expects for the folder is not a folder name: " + base); return 0; }
  fs.mkdirSync(path.join(C, base), { recursive: true }); fs.writeFileSync(path.join(C, base, "theirs.txt"), "kept");
  fs.mkdirSync(path.join(C, base + "-2"));
  const r = make(JSON.parse(JSON.stringify(vals)), { final: false });
  ok(r.ok && r.folder === base + "-3" && fs.readdirSync(path.join(C, base)).join() === "theirs.txt" && fs.readFileSync(path.join(C, base, "theirs.txt"), "utf8") === "kept" && !fs.readdirSync(path.join(C, base + "-2")).length
    && fs.statSync(path.join(C, base + "-3", "services-agreement-el.pdf")).size > 1000 && !fs.readdirSync(C).some((n) => n.startsWith(".incoming")),
    "publishing: a folder with the contract's name, full or empty, is left as it is and the contract takes the next name " + JSON.stringify(r.folder || r.errors));
  return 3;
}

(async () => {
  placesTests();
  await plainCopyTests();
  privacyTests();
  guideTests();
  await serverTests();
  await demoTests();
  builderVerifyTests();
  refusalTests();
  lockTests();
  const extra = publishTests();
  // 4. builds: drafts for every instalment count with a fee that divides, the lump draft, a final per mode
  const builds = [];
  if (!QUICK) for (let n = 2; n <= 11; n++) builds.push([`draft n=${n}`, { mode: "instalments", n_inst: String(n), services: svc(n * 2000, n * 2000, n * 1000) }, false]);
  builds.push(["draft lump", { mode: "lump", services: svc(20000, 20000, 10000) }, false]);
  builds.push(["draft with an empty category", { mode: "instalments", services: svc(30000, 20000, 0) }, false]);
  builds.push(["final instalments", SAMPLE, true]);
  builds.push(["final 11 instalments", { ...SAMPLE, n_inst: "11", services: [...svc(25000, 20000, 0), { name: { el: "Συμβουλευτική", en: "Consulting" }, cat: "consulting", unit: "hour", qty: "40", price: "250" }] }, true]);
  builds.push(["final lump, Greek client name", { ...SAMPLE, mode: "lump", cli_name: "ΔΟΚΙΜΗ ΑΕ", n_inst: undefined }, true]);
  for (const [name, vals, final] of builds) {
    const r = make(JSON.parse(JSON.stringify(vals)), { final });
    ok(r.ok, `build ${name}${r.ok ? "" : ": " + JSON.stringify(r.errors)}`);
  }
  const made = fs.existsSync(process.env.SAK_CONTRACTS) ? fs.readdirSync(process.env.SAK_CONTRACTS) : [];
  ok(made.filter((n) => !n.startsWith(".")).length === builds.length + 2 + extra, `one folder per build (${made.length})`);
  // what this system could not run, by name; the automatic runs fix the number per system, so that a case that
  // stops running somewhere is seen
  if (process.env.SAK_EXPECT_SKIPS !== undefined) ok(String(skipped.length) === process.env.SAK_EXPECT_SKIPS, `${skipped.length} cases could not run on this system, ${process.env.SAK_EXPECT_SKIPS} were expected (SAK_EXPECT_SKIPS)`);
  for (const s of skipped) console.log("SKIPPED", s);
  console.log(`personal data files the kit was compared with: ${COMPARED === null ? "the comparison did not run" : COMPARED}`);
  console.log(`${pass} passed, ${failed} failed, ${skipped.length} skipped (${process.platform}, Node ${process.versions.node}, Python ${PY.version || "?"})`);
  if (!failed) { try { fs.rmSync(TMP, tools.RM); } catch (e) { console.log("the test folder could not be removed:", TMP); } } else console.log("kept for inspection:", TMP);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); for (const c of CHILDREN) { try { kill(c); } catch (_) { /* gone already */ } } process.exit(1); });
