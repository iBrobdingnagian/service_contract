"use strict";
// Fill a contract template (1_templates/*.md) with the form's values.
// Part A gets the Greek form of every value, Part B the English one. Nothing is written here:
// validate() checks the values, fill() returns the Markdown. make_contract.js writes the files.
const fs = require("fs");
const path = require("path");

const KIT = path.resolve(__dirname, "..");
const FIELDS = JSON.parse(fs.readFileSync(path.join(KIT, "1_templates", "fields.json"), "utf8")).fields;
const BY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
const TERM = 12; // the approval sheet's accrual line and the 5.3 wording are written for a 12-month term

const WORDS = {
  fem: { 2: "δύο", 3: "τρεις", 4: "τέσσερις", 5: "πέντε", 6: "έξι", 7: "επτά", 8: "οκτώ", 9: "εννέα", 10: "δέκα", 11: "έντεκα" },
  neu: { 2: "δύο", 3: "τρία", 4: "τέσσερα", 5: "πέντε", 6: "έξι", 7: "επτά", 8: "οκτώ", 9: "εννέα", 10: "δέκα" },
  masc: { 1: "ένας", 2: "δύο", 3: "τρεις", 4: "τέσσερις", 5: "πέντε" },
  en: { 1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten", 11: "eleven", 12: "twelve" },
};
const ordEn = (n) => n + ((n % 100 >= 11 && n % 100 <= 13) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"));
const UNITS = {
  hours: { el: ["ώρα", "ώρες"], en: ["hour", "hours"] },
  shours: { el: ["ώρα υποστήριξης", "ώρες υποστήριξης"], en: ["support hour", "support hours"] },
  bdays: { el: ["εργάσιμη ημέρα", "εργάσιμες ημέρες"], en: ["business day", "business days"] },
};

// characters and words the builder or the checker refuse in contract text, or that Markdown would read as marks
const BAD_CHARS = /[[\]{}|\\<>●`«»“”"\r\n\t［］｛｝〈〉《》‹›＜＞⟦⟧〔〕【】]/;
// control, format (zero-width, direction marks) and line/paragraph separators: never in contract text
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Default_Ignorable_Code_Point}\u2028\u2029]/u;
// digits other than 0-9 (Arabic-Indic, fullwidth…) would escape the number checks
const OTHER_DIGITS = /(?![0-9])\p{Nd}/u;
const BAD_WORDS = /https?:|www\.|&#|\btemplate\b|artifact|pending|πρότυπο|claude|anthropic|notes before signing|σημειώσεις πριν/i;
// text folded for comparing words: no accents, lower case, final sigma as sigma (equivalent spellings compare equal)
const fold = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ");
// words that must never reach a contract and are private themselves (user names, internal names): one per line in a file
// kept with the personal data, never in the kit. Ignored: entries under 4 characters (they would match ordinary words),
// comments (#) and the lines meant only for the kit's privacy test (kit:). The file is read again whenever it changes,
// so the running form follows it. No file means no private words; a file that is there but cannot be read stops the kit.
const LEAK_WORDS_FILE = process.env.SAK_LEAK_WORDS_FILE ? path.resolve(process.env.SAK_LEAK_WORDS_FILE)
  : path.join(require("./paths").dataDir(), "leak-words.txt");
let leakCache = { key: null, words: [] };
function privateWords() {
  let st;
  try { st = fs.statSync(LEAK_WORDS_FILE); } catch (e) { if (e.code !== "ENOENT") throw e; leakCache = { key: null, words: [] }; return leakCache.words; }
  const key = `${st.mtimeMs}:${st.size}:${st.ino}`;
  if (leakCache.key !== key) {
    const words = fs.readFileSync(LEAK_WORDS_FILE, "utf8").split(/\r?\n/).map((s) => fold(s.trim())).filter((s) => s.length >= 4 && !s.startsWith("#") && !s.startsWith("kit:"));
    leakCache = { key, words };
  }
  return leakCache.words;
}
privateWords();   // a list that cannot be read stops the kit when it starts, not at the first check
// the single-payment version refuses instalment words anywhere (builder and checker): never in a service name
const INSTALMENT_WORD = (t) => /(?<![\p{L}\p{N}])δοσ(?:η|ησ|εισ|εων)(?![\p{L}\p{N}])|\binstal+ments?\b/u.test(fold(t));

// ---------- services (Annex 4) ----------
// categories: the exact terms of clause 5.2 in each language, and the 5.2 amount each one adds up to
const SERVICE_CATS = {
  hosting: { el: "Hosting", en: "Hosting", split: "split_hosting", label: "Φιλοξενία (hosting)" },
  security: { el: "Security Assessment", en: "Security assessment", split: "split_security", label: "Αξιολόγηση ασφάλειας" },
  consulting: { el: "Consulting", en: "Consulting", split: "split_consulting", label: "Συμβουλευτικές υπηρεσίες" },
};
// units: a month or a year never exceeds the 12-month term of clause 6.1
const SERVICE_UNITS = {
  month: { el: ["μήνας", "μήνες"], en: ["month", "months"], max: 12, label: "μήνας" },
  hour: { el: ["ώρα", "ώρες"], en: ["hour", "hours"], max: 10000, label: "ώρα" },
  year: { el: ["έτος", "έτη"], en: ["year", "years"], max: 1, label: "έτος" },
  once: { el: ["(εφάπαξ)", "φορές"], en: ["(one-off)", "times"], max: 100, label: "εφάπαξ" },
};
// penetration test types: a Security Assessment line may carry one, each with its own price. Clause 2.2 names exactly the
// types of the contract's own lines, in this order; no typed line, no penetration test in 2.2.
const PENTEST_TYPES = {
  external: { el: "εξωτερική", en: "external", label: "εξωτερική" },
  internal: { el: "εσωτερική", en: "internal", label: "εσωτερική" },
  application: { el: "εφαρμογής", en: "application", label: "εφαρμογής" },
};
// a line named as a penetration test: without a type it would be billed in Annex 4 and missing from clause 2.2.
// A check by name can only catch the usual wordings (παρείσδυση, διείσδυση, penetration, pen test, pen-test with any
// kind of dash, pentest); the form also shows, under the lines, what 2.2 will say.
const PENTEST_NAME = (t) => /παρεισδυσ|διεισδυσ|penetration|(?<![a-z])pen[\s\p{Pd}.]*test/u.test(fold(t));
// the words a service name uses for each type: a line of one type named as another would print two different promises
// (clause 2.2 follows the type, Annex 4 prints the name)
const PENTEST_WORDS = { external: /εξωτερικ|external/, internal: /εσωτερικ|internal/, application: /εφαρμογ|application/ };
const MAX_PRICE = 1000000000; // cents: 10.000.000,00 €
const MAX_LINES = 30, MAX_CATALOG = 50;
// the quantity cell always starts with the number: "12 μήνες", "1 ώρα", "1 (εφάπαξ)", "2 φορές"
const qtyCell = (q, unit, L) => `${q} ${SERVICE_UNITS[unit][L][q === 1 ? 0 : 1]}`;
const GREEK = /[\u0370-\u03ff\u1f00-\u1fff]/;

const empty = (x) => x === undefined || x === null || (typeof x === "string" && x.trim() === "") ||
  (typeof x === "object" && !Array.isArray(x) && x !== null && empty(x.el) && empty(x.en));

function money(s) {
  const t = String(s).replace(/[\s€]/g, "");
  let m;
  if (/^\d+$/.test(t)) return Number(t) * 100;
  if ((m = t.match(/^(\d{1,3}(?:\.\d{3})+)$/))) return Number(m[1].replace(/\./g, "")) * 100;      // 50.000
  if ((m = t.match(/^(\d{1,3}(?:\.\d{3})*|\d+),(\d{1,2})$/))) return Number(m[1].replace(/\./g, "")) * 100 + Number(m[2].padEnd(2, "0"));
  if ((m = t.match(/^(\d{1,3}(?:,\d{3})*|\d+)\.(\d{1,2})$/))) return Number(m[1].replace(/,/g, "")) * 100 + Number(m[2].padEnd(2, "0"));
  return NaN;
}
function fmtMoney(c, L) {
  const s = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, L === "el" ? "." : ",");
  return `${s}${L === "el" ? "," : "."}${String(c % 100).padStart(2, "0")}`;
}
function parseDate(s) {
  const t = String(s).trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/), y, mo, d;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo) || y < 2000 || y > 2100) return null;
  return { y, mo, d };
}
function daysIn(y, mo) { return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }
function addMonths(dt, k) {
  const idx = dt.mo - 1 + k, y = dt.y + Math.floor(idx / 12), mo = (idx % 12) + 1;
  return { y, mo, d: Math.min(dt.d, daysIn(y, mo)) };
}
const fmtDate = (dt) => `${String(dt.d).padStart(2, "0")}.${String(dt.mo).padStart(2, "0")}.${dt.y}`;
const isoDate = (dt) => `${dt.y}-${String(dt.mo).padStart(2, "0")}-${String(dt.d).padStart(2, "0")}`;
// today on this machine's clock (not UTC: late in the evening UTC is already tomorrow, early in the morning still yesterday)
const localToday = () => { const d = new Date(); return isoDate({ y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate() }); };
function afmOk(a) {
  if (!/^\d{9}$/.test(a) || a === "000000000") return false;
  let s = 0;
  for (let i = 0; i < 8; i++) s += Number(a[i]) * 2 ** (8 - i);
  return (s % 11) % 10 === Number(a[8]);
}
function ibanOk(i) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(i) || (i.startsWith("GR") && i.length !== 27)) return false;
  const r = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let m = 0;
  for (const ch of r) m = (m * 10 + Number(ch)) % 97;
  return m === 1;
}
// numbers in their order: "09:00–17:00" and "17:00–09:00" are different obligations
const digitsOf = (s) => (String(s).match(/\d+/g) || []).map((d) => d.replace(/^0+(?=\d)/, "")).join(" ");
const md = (s) => String(s).replace(/([*_#~])/g, "\\$1");        // keep Markdown from reading a value as a mark
const ph = (s) => s.replace(/\[/g, "\\[").replace(/\]/g, "\\]");  // a draft placeholder, written the way the sources write it

// ---------- validation ----------
// one check for every piece of contract text: returns the cleaned text, or { msg } when refused
function checkText(s, max = 300) {
  if (typeof s !== "string") return { msg: "πρέπει να είναι κείμενο" };
  if (INVISIBLE.test(s.replace(/[\r\n\t]/g, ""))) return { msg: "περιέχει αόρατο χαρακτήρα (π.χ. από αντιγραφή)· πληκτρολογήστε το ξανά" };
  const t = s.normalize("NFC").replace(/\p{Zs}/gu, " ").trim().replace(/\s+/g, " ");
  if (t && !/[\p{L}\p{N}]/u.test(t)) return { msg: "χωρίς γράμματα ή αριθμούς" };
  if (OTHER_DIGITS.test(t) || /\p{No}|\p{Nl}/u.test(t)) return { msg: "αριθμοί μόνο με τα ψηφία 0–9" };
  if (t.length > max) return { msg: `πάνω από ${max} χαρακτήρες` };
  if (BAD_CHARS.test(t)) return { msg: "περιέχει χαρακτήρα που δεν επιτρέπεται ( [ ] { } | \\ < > « » \" ● ` ή αλλαγή γραμμής)" };
  const folded = fold(t);
  if (BAD_WORDS.test(t) || privateWords().some((w) => folded.includes(w))) return { msg: "περιέχει διεύθυνση web ή λέξη που δεν επιτρέπεται στη σύμβαση" };
  if (/\d[.,]\d/.test(t)) return { msg: "αριθμός με τελεία ή κόμμα ανάμεσα σε ψηφία: γράψτε τον χωρίς διαχωριστικά ή με κενό" };
  return t;
}

// a catalog item or a contract line; returns { item } or { msg }
function checkService(x, line) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return { msg: "μη έγκυρη γραμμή" };
  const allowed = line ? ["name", "cat", "unit", "qty", "price", "list_price", "pentest"] : ["name", "cat", "unit", "price", "pentest"];
  const extra = Object.keys(x).find((k) => !allowed.includes(k));
  if (extra) return { msg: `άγνωστο στοιχείο ${extra}` };
  if (!x.name || typeof x.name !== "object" || empty(x.name.el) || empty(x.name.en)) return { msg: "όνομα υπηρεσίας στα ελληνικά και στα αγγλικά" };
  const el = checkText(x.name.el, 80), en = checkText(x.name.en, 80);
  if (typeof el !== "string") return { msg: `όνομα (ελληνικά): ${el.msg}` };
  if (typeof en !== "string") return { msg: `όνομα (αγγλικά): ${en.msg}` };
  if (digitsOf(el) !== digitsOf(en)) return { msg: `«${el}»: οι αριθμοί στο ελληνικό και στο αγγλικό όνομα πρέπει να είναι ίδιοι` };
  if (INSTALMENT_WORD(el) || INSTALMENT_WORD(en)) return { msg: `«${el}»: χωρίς τη λέξη δόση / instalment στο όνομα` };
  // Markdown marks and entities would be read differently by the builder and the checker
  if (/[*_#~&]/.test(el + en)) return { msg: `«${el}»: χωρίς τους χαρακτήρες * _ # ~ & στο όνομα` };
  // an ordinal alone (3η, 3rd) would read as an instalment row
  if (/^\d+(η|st|nd|rd|th)$/i.test(el) || /^\d+(η|st|nd|rd|th)$/i.test(en)) return { msg: `«${el}»: όνομα που μοιάζει με αριθμό δόσης` };
  // the Annex 4 table is read back by its head cell and its total row: a name may be neither
  if ([el, en].some((t) => ["συνολο", "total", "υπηρεσια", "service"].includes(fold(t)))) return { msg: `«${el}»: το όνομα δεν μπορεί να είναι Σύνολο / Total / Υπηρεσία / Service` };
  if (typeof x.cat !== "string" || !Object.hasOwn(SERVICE_CATS, x.cat)) return { msg: `«${el}»: μη έγκυρη κατηγορία` };
  if (typeof x.unit !== "string" || !Object.hasOwn(SERVICE_UNITS, x.unit)) return { msg: `«${el}»: μη έγκυρη μονάδα` };
  const prim = (y) => typeof y === "string" || (typeof y === "number" && Number.isFinite(y));
  if (!prim(x.price) || (line && !prim(x.qty)) || (line && !empty(x.list_price) && !prim(x.list_price))) return { msg: `«${el}»: τιμή και ποσότητα πρέπει να είναι αριθμοί` };
  const price = money(x.price);
  if (!Number.isSafeInteger(price) || price <= 0 || price > MAX_PRICE) return { msg: `«${el}»: τιμή σε ευρώ, από 0,01 έως 10.000.000,00` };
  const item = { name: { el, en }, cat: x.cat, unit: x.unit, price };
  // the penetration test type: one of the known ones, and only on a Security Assessment line (2.2 is where it is named)
  if (x.pentest !== undefined && x.pentest !== null && x.pentest !== "") {
    if (typeof x.pentest !== "string" || !Object.hasOwn(PENTEST_TYPES, x.pentest)) return { msg: `«${el}»: μη έγκυρο είδος δοκιμής παρείσδυσης` };
    if (x.cat !== "security") return { msg: `«${el}»: είδος δοκιμής παρείσδυσης μόνο σε υπηρεσία της κατηγορίας ${SERVICE_CATS.security.label}` };
    // the name must not say another type than the line carries (the name is printed in Annex 4, the type in 2.2).
    // Each language on its own: the right word in the Greek name does not cover a wrong one in the English name
    for (const [lang, name] of [["ελληνικά", el], ["αγγλικά", en]]) {
      const said = fold(name);
      const other = Object.keys(PENTEST_TYPES).find((t) => t !== x.pentest && PENTEST_WORDS[t].test(said));
      if (other && !PENTEST_WORDS[x.pentest].test(said))
        return { msg: `«${el}»: το όνομα λέει «${PENTEST_TYPES[other].el}» στα ${lang}, ενώ το είδος της γραμμής είναι «${PENTEST_TYPES[x.pentest].el}»· διαλέξτε τη σωστή υπηρεσία από τον κατάλογο ή αλλάξτε το είδος` };
    }
    item.pentest = x.pentest;
  }
  if (!line) return { item };
  const u = SERVICE_UNITS[x.unit], q = String(x.qty === undefined ? "" : x.qty).trim();
  if (!/^\d{1,6}$/.test(q) || Number(q) < 1 || Number(q) > u.max) return { msg: `«${el}»: ποσότητα από 1 έως ${u.max} (${u.label})` };
  item.qty = Number(q);
  item.amount = item.qty * price;
  if (!empty(x.list_price)) {
    const lp = money(x.list_price);
    if (!Number.isSafeInteger(lp) || lp <= 0 || lp > MAX_PRICE) return { msg: `«${el}»: μη έγκυρη τιμή καταλόγου` };
    item.list_price = lp;
  } else item.list_price = null;
  return { item };
}

// ---------- contract template ----------
// what a saved template may hold: an explicit list, so a new field never enters it by default. Never the provider
// (saved on its own), the client, the contract number, the dates, the computed amounts, consult_hours (from the hour
// lines), the penetration test of 2.2 (from the lines' types, which the service lines keep) or the price basis (per
// contract). A test pins that every field is in exactly one of the two lists.
const TEMPLATE_KEYS = ["mode", "n_inst", "sign_place", "services", "vat_rate", "hourly_rate", "pay_days", "suspend_days", "refund_days", "cap",
  "hosted_systems", "res_vcpu", "res_ram", "res_storage", "res_traffic", "data_location", "backup_freq", "backup_days", "restore_every",
  "retest_count", "retest_days", "meeting_every", "carry_over",
  "maint_notice", "incident_hours", "report_days", "approval_days", "cure_days", "data_days", "conf_years", "fm_days", "courts", "notice_form",
  "sla", "support_hours", "resp_crit_first", "resp_crit_fix", "resp_high_first", "resp_high_fix", "resp_norm_first", "resp_norm_fix", "credit_pct", "credit_days",
  "data_subjects", "data_types", "subprocessors", "subproc_days", "breach_hours", "revenue_center", "contract_owner"];
const NOT_TEMPLATE_KEYS = ["contract_no", "sign_date", "start_date", "consult_hours", "fee_net", "split_hosting", "split_security", "split_consulting",
  "basis_hosting", "basis_security", "basis_consulting", "pentest", "pentest_scope"];
// typed fields of templates saved before the penetration test came from the service lines: dropped on load and on save,
// never an error (an unreadable template would block every final)
const LEGACY_TEMPLATE_KEYS = ["pentest", "pentest_scope"];

// a template as the form sends it: kept in the form's own shape (text, yes/no, el/en pairs, service lines with prices
// as text), never as validated values (those hold cents). Returns { errors, values }.
function validateTemplate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["μη έγκυρο πρότυπο"], values: {} };
  const errors = [], out = {};
  for (const [k, x] of Object.entries(raw)) {
    const f = BY[k];
    if (LEGACY_TEMPLATE_KEYS.includes(k)) continue;
    if (!TEMPLATE_KEYS.includes(k)) { errors.push(`${f ? f.label : k}: δεν αποθηκεύεται στο πρότυπο`); continue; }
    if (k === "services") continue;
    const shapeOk = f.type === "bool" ? typeof x === "boolean"
      : f.type === "pair" ? x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).every((n) => n === "el" || n === "en") && typeof (x.el ?? "") === "string" && typeof (x.en ?? "") === "string"
      : typeof x === "string";
    if (!shapeOk) { errors.push(`${f.label}: μη έγκυρη τιμή`); continue; }
    // stored as the contract will print it: one line, single spaces (a line break would be lost in the form's boxes)
    const norm = (t) => t.normalize("NFC").replace(/\p{Zs}/gu, " ").trim().replace(/\s+/g, " ");
    out[k] = f.type === "pair" ? { el: norm(x.el || ""), en: norm(x.en || "") } : f.type === "bool" ? x : norm(x);
  }
  const lines = raw.services === undefined ? [] : raw.services;
  if (!Array.isArray(lines) || lines.length > MAX_LINES) errors.push(`υπηρεσίες: έως ${MAX_LINES} γραμμές`);
  else {
    out.services = [];
    lines.forEach((x, i) => {
      const r = checkService(x, true);
      if (r.msg) errors.push(`υπηρεσία ${i + 1}: ${r.msg}`);
      else out.services.push({ name: r.item.name, cat: r.item.cat, unit: r.item.unit, qty: String(r.item.qty), price: fmtMoney(r.item.price, "el"),
        list_price: r.item.list_price === null ? "" : fmtMoney(r.item.list_price, "el"), ...(r.item.pentest ? { pentest: r.item.pentest } : {}) });
    });
  }
  if (!errors.length) {
    // the values themselves: the same checks as a draft, on the template's own fields only. Without lines there is no
    // fee yet: the "pick a service" message is dropped and the fee checks (VAT, equal instalments) do not run
    const noLines = !out.services || !out.services.length;
    const { errors: e } = validate(noLines ? { ...out, services: undefined } : out, false);
    for (const x of e) if (TEMPLATE_KEYS.includes(x.key) && !(noLines && x.key === "services")) errors.push(`${x.label}: ${x.msg}`);
  }
  return { errors, values: errors.length ? {} : out };
}

// the provider's catalog: all rows good, or the whole list refused
function validateCatalog(items) {
  if (!Array.isArray(items)) return { errors: ["ο κατάλογος πρέπει να είναι λίστα"], items: [] };
  if (items.length > MAX_CATALOG) return { errors: [`έως ${MAX_CATALOG} υπηρεσίες`], items: [] };
  const errors = [], clean = [];
  items.forEach((x, i) => {
    const r = checkService(x, false);
    if (r.msg) errors.push(`γραμμή ${i + 1}: ${r.msg}`);
    else clean.push({ ...r.item, price: fmtMoney(r.item.price, "el") });
  });
  return { errors, items: errors.length ? [] : clean };
}

// today: the local day as YYYY-MM-DD (given by the tests; otherwise this machine's clock)
function validate(raw, final, today = localToday()) {
  const errors = [], warnings = [], v = {};
  const err = (key, msg) => errors.push({ key, label: BY[key] ? BY[key].label : key, msg });
  if (!raw || typeof raw !== "object") return { errors: [{ key: "", label: "", msg: "δεν δόθηκαν τιμές" }], warnings, v };
  for (const k of Object.keys(raw)) if (!BY[k]) err(k, "άγνωστο πεδίο");
  const mode = raw.mode === "lump" ? "lump" : raw.mode === "instalments" || empty(raw.mode) ? "instalments" : null;
  if (!mode) err("mode", "άγνωστος τρόπος πληρωμής");
  v.mode = mode || "instalments";
  const text = (k, s) => { const t = checkText(s); if (typeof t === "string") return t; err(k, t.msg); return null; };
  // services first: they give the fee, the 5.2 split and the consulting hours the fields below rely on
  let hours = 0;
  const lines = raw.services;
  if (!Array.isArray(lines) || !lines.length) err("services", "επιλέξτε τουλάχιστον μία υπηρεσία από τον κατάλογο");
  else if (lines.length > MAX_LINES) err("services", `έως ${MAX_LINES} γραμμές`);
  else {
    v.services = [];
    lines.forEach((x, i) => { const r = checkService(x, true); if (r.msg) err("services", `γραμμή ${i + 1}: ${r.msg}`); else v.services.push(r.item); });
    if (v.services.length === lines.length) {
      v.fee_net = v.services.reduce((a, l) => a + l.amount, 0);
      for (const c of Object.values(SERVICE_CATS)) v[c.split] = 0;
      for (const l of v.services) v[SERVICE_CATS[l.cat].split] += l.amount;
      hours = v.services.filter((l) => l.cat === "consulting" && l.unit === "hour").reduce((a, l) => a + l.qty, 0);
      if (hours === 1) err("services", "οι ώρες συμβουλευτικής είναι τουλάχιστον 2 (η 2.3 τις γράφει στον πληθυντικό)");
      if (!Number.isSafeInteger(v.fee_net) || v.fee_net > MAX_PRICE) err("services", "το σύνολο ξεπερνά τα 10.000.000,00 €");
      for (const [id, c] of Object.entries(SERVICE_CATS)) if (!v[c.split]) {
        const m = `καμία υπηρεσία στην κατηγορία ${c.label}, ενώ το Άρθρο 2 την περιγράφει`;
        if (final) err("services", m); else warnings.push(m);
      }
    } else delete v.services;
  }
  // clause 2.2 names the penetration test types of the lines themselves, so what is billed (Annex 4) is what is promised
  const types = Object.keys(PENTEST_TYPES).filter((t) => (v.services || []).some((l) => l.pentest === t));
  v.pentest = types.length > 0;
  v.pentest_scope = v.pentest ? { el: types.map((t) => PENTEST_TYPES[t].el).join(", "), en: types.map((t) => PENTEST_TYPES[t].en).join(", ") } : null;
  // a typed line whose name also speaks of another type ("internal and external penetration test"): the name is
  // accepted (an external test of an application is a fair name), but 2.2 will say only the types the lines carry, so
  // a type that the name mentions and no line of the contract carries is pointed out
  for (const l of v.services || []) if (l.pentest) {
    const said = [fold(l.name.el), fold(l.name.en)];
    const extra = Object.keys(PENTEST_TYPES).filter((t) => t !== l.pentest && said.some((s) => PENTEST_WORDS[t].test(s)) && !types.includes(t));
    if (extra.length) warnings.push(`«${l.name.el}»: το όνομα αναφέρει και δοκιμή παρείσδυσης «${extra.map((t) => PENTEST_TYPES[t].el).join(", ")}», ενώ η 2.2 θα γράψει μόνο «${v.pentest_scope.el}»· αν χρεώνεται και αυτό το είδος, προσθέστε τη δική του γραμμή από τον κατάλογο`);
  }
  // a line without a type whose name speaks of a penetration test. In the category where the test itself belongs it
  // needs its type (warning in a draft, refusal in a final). In another category the name may only mention one (a
  // review of its report, training): a type cannot be set there, so the line is let through with a warning
  for (const l of v.services || []) if (!l.pentest && (PENTEST_NAME(l.name.el) || PENTEST_NAME(l.name.en))) {
    if (l.cat === "security") {
      const m = `«${l.name.el}»: ορίστε το είδος της δοκιμής παρείσδυσης (εξωτερική, εσωτερική ή εφαρμογής)· χωρίς αυτό η 2.2 δεν την αναφέρει, ενώ το Παράρτημα 4 τη χρεώνει`;
      if (final) err("services", m); else warnings.push(m);
    } else warnings.push(`«${l.name.el}»: το όνομα αναφέρει δοκιμή παρείσδυσης, αλλά η γραμμή δεν είναι στην κατηγορία ${SERVICE_CATS.security.label}· η 2.2 δεν θα την αναφέρει. Αν η γραμμή είναι η ίδια η δοκιμή, βάλτε τη σε εκείνη την κατηγορία με το είδος της`);
  }
  // contracts saved before the types carried the 2.2 line as two typed fields: those values are ignored, and said so
  if (v.services && (raw.pentest !== undefined || !empty(raw.pentest_scope)))
    warnings.push(`παλιά μορφή σύμβασης: η δοκιμή παρείσδυσης της 2.2 βγαίνει πλέον από τις γραμμές υπηρεσιών (τώρα: ${v.pentest ? v.pentest_scope.el : "δεν αναφέρεται"})· η παλιά τιμή αγνοήθηκε`);
  // contracts saved before the catalog carried the fee and split as typed fields
  for (const k of ["fee_net", "split_hosting", "split_security", "split_consulting"]) {
    if (empty(raw[k])) continue;
    if (!v.services) err("services", "παλιά μορφή σύμβασης: η αμοιβή βγαίνει πλέον από τις υπηρεσίες· επιλέξτε υπηρεσίες από τον κατάλογο");
    else if (money(raw[k]) !== v[k]) err("services", `παλιά μορφή σύμβασης: το ${BY[k].label} δεν ισούται με το άθροισμα των υπηρεσιών`);
  }
  for (const f of FIELDS) {
    if (f.key === "mode" || f.computed || f.type === "services") continue;
    if (f.only && f.only !== v.mode) { if (!empty(raw[f.key])) warnings.push(`${f.label}: αγνοείται σε αυτόν τον τρόπο πληρωμής`); continue; }
    let x = raw[f.key];
    if (f.key === "consult_hours" && empty(x) && hours > 0) x = String(hours);
    if (empty(x) && f.default !== undefined) x = f.default;
    if (empty(x)) {
      const optional = f.internal || f.key === "cap" || (f.key === "pentest_scope" && raw.pentest === false);
      if (final && !optional) err(f.key, "υποχρεωτικό για το τελικό κείμενο");
      v[f.key] = null;
      continue;
    }
    switch (f.type) {
      case "text": case "email": case "phone": case "digits": {
        const t = text(f.key, x); if (t === null) break;
        if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(t)) { err(f.key, "μη έγκυρο email"); break; }
        if (f.type === "phone" && !/^\+?[\d ()-]{6,20}$/.test(t)) { err(f.key, "μη έγκυρο τηλέφωνο (ψηφία, κενά, +, -, παρενθέσεις)"); break; }
        if (f.type === "digits" && !/^\d{1,15}$/.test(t)) { err(f.key, "μόνο ψηφία"); break; }
        v[f.key] = t; break;
      }
      case "afm": { const t = String(x).replace(/\s/g, ""); if (!afmOk(t)) err(f.key, "μη έγκυρο ΑΦΜ (9 ψηφία με σωστό ψηφίο ελέγχου)"); else v[f.key] = t; break; }
      case "iban": { const t = String(x).replace(/\s/g, "").toUpperCase(); if (!ibanOk(t)) err(f.key, "μη έγκυρο IBAN"); else v[f.key] = t; break; }
      case "pair": {
        if (typeof x !== "object" || empty(x.el) || empty(x.en)) { err(f.key, "συμπληρώστε και το ελληνικό και το αγγλικό"); break; }
        const el = text(f.key, x.el), en = text(f.key, x.en); if (el === null || en === null) break;
        if (digitsOf(el) !== digitsOf(en)) { err(f.key, "οι αριθμοί στο ελληνικό και στο αγγλικό πρέπει να είναι ίδιοι"); break; }
        if (f.oneword && (/\s/.test(el) || /\s/.test(en))) { err(f.key, "μία λέξη χωρίς κενά"); break; }
        if (GREEK.test(en) && f.key !== "prov_rep_role" && f.key !== "cli_rep_role") warnings.push(`${f.label}: το αγγλικό κείμενο έχει ελληνικά γράμματα`);
        v[f.key] = { el, en }; break;
      }
      case "int": {
        const t = String(x).trim();
        if (!/^\d{1,7}$/.test(t)) { err(f.key, "ακέραιος αριθμός"); break; }
        const n = Number(t);
        if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) { err(f.key, `από ${f.min} έως ${f.max}`); break; }
        v[f.key] = n; break;
      }
      case "money": { const c = money(x); if (!Number.isSafeInteger(c) || c <= 0) err(f.key, "ποσό σε ευρώ, π.χ. 50000 ή 50.000,00"); else v[f.key] = c; break; }
      case "percent": {
        const m = String(x).trim().match(/^(\d{1,3})[.,](\d{1,3})$/);
        if (!m || Number(`${m[1]}.${m[2]}`) <= 0 || Number(`${m[1]}.${m[2]}`) > 100) { err(f.key, "ποσοστό με δεκαδικό, π.χ. 99,9"); break; }
        v[f.key] = { el: `${m[1]},${m[2]}`, en: `${m[1]}.${m[2]}` }; break;
      }
      case "date": { const d = parseDate(x); if (!d) err(f.key, "μη έγκυρη ημερομηνία"); else v[f.key] = d; break; }
      case "select": { const o = f.options.find((o) => o.id === x); if (!o) err(f.key, "μη έγκυρη επιλογή"); else v[f.key] = o; break; }
      case "bool": { if (typeof x !== "boolean") err(f.key, "ναι ή όχι"); else v[f.key] = x; break; }
      default: err(f.key, `άγνωστος τύπος ${f.type}`);
    }
  }
  if (v.prov_trade && GREEK.test(v.prov_trade)) err("prov_trade", "με λατινικούς χαρακτήρες (το αγγλικό έγγραφο τη δείχνει στο εξώφυλλο)");
  // the hours of clause 2.3 and the consulting hours of Annex 4 are one figure
  if (hours > 0 && v.consult_hours && v.consult_hours !== hours) {
    const m = `οι ώρες της 2.3 (${v.consult_hours}) πρέπει να ισούνται με τις ώρες συμβουλευτικής του Παραρτήματος 4 (${hours})`;
    if (final) err("consult_hours", m); else warnings.push(m);
  }
  // amounts: the fee, VAT and equal instalments must come out exact to the cent
  const fee = v.fee_net, rate = v.vat_rate;
  if (fee && rate !== undefined && rate !== null) {
    if ((fee * rate) % 100 !== 0) err("services", `ο ΦΠΑ ${rate}% δεν βγαίνει ακριβής στο λεπτό για σύνολο ${fmtMoney(fee, "el")} €· αλλάξτε μια τιμή ή ποσότητα`);
    else {
      v.fee_vat = (fee * rate) / 100;
      v.fee_total = fee + v.fee_vat;
      v.allowed_n = [];
      for (let n = 2; n <= 11; n++) if (fee % n === 0 && v.fee_vat % n === 0) v.allowed_n.push(n);
      if (v.mode === "instalments" && v.n_inst && !v.allowed_n.includes(v.n_inst))
        err("n_inst", `οι δόσεις δεν βγαίνουν ίσες στο λεπτό· επιτρέπονται: ${v.allowed_n.join(", ") || "καμία"}`);
    }
  }
  if (!v.cap && fee) v.cap = fee;
  if (v.sign_date && v.start_date && isoDate(v.start_date) < isoDate(v.sign_date)) warnings.push("Η Ημερομηνία Έναρξης είναι πριν από την υπογραφή");
  // the signing date is the day the contract is handed over for signature: a day that has passed is never right.
  // A draft only says so; the final text is refused (a form left open overnight still shows yesterday).
  if (v.sign_date && isoDate(v.sign_date) < today) {
    const m = `η ${fmtDate(v.sign_date)} έχει περάσει· βάλτε την ημέρα που η σύμβαση δίνεται για υπογραφή (σήμερα ή αργότερα)`;
    if (final) err("sign_date", m); else warnings.push(`Ημερομηνία υπογραφής: ${m}`);
  }
  return { errors, warnings, v };
}

// ---------- rendering ----------
function renderers(v) {
  const fld = (k, L) => {
    const f = BY[k], x = v[k];
    if (x === null || x === undefined) return f.ph ? ph(f.ph[L]) : "\\[●\\]";
    switch (f.type) {
      case "pair": case "percent": return md(x[L]);
      case "select": return md(x[L]);
      case "money": return fmtMoney(x, L);
      case "date": return fmtDate(x);
      case "iban": return x.replace(/(.{4})(?=.)/g, "$1 ");
      case "int": return f.unit ? `${x} ${UNITS[f.unit][L][x === 1 ? 0 : 1]}` : String(x);
      default: return md(x);
    }
  };
  const special = {
    fee_vat: (L) => (v.fee_vat !== undefined ? fmtMoney(v.fee_vat, L) : "\\[●\\]"),
    fee_total: (L) => (v.fee_total !== undefined ? fmtMoney(v.fee_total, L) : "\\[●\\]"),
    conf_years: (L) => (v.conf_years ? `${(L === "el" ? WORDS.neu : WORDS.en)[v.conf_years]} (${v.conf_years})` : "\\[●\\]"),
    retests: (L) => {
      const n = v.retest_count;
      if (!n) return L === "el" ? "\\[●\\] επανέλεγχοι" : "\\[●\\] retests";
      return L === "el" ? `${WORDS.masc[n]} (${n}) ${n === 1 ? "επανέλεγχος" : "επανέλεγχοι"}` : `${WORDS.en[n]} (${n}) ${n === 1 ? "retest" : "retests"}`;
    },
    prov_contact: (L) => ["prov_contact_name", "prov_contact_email", "prov_contact_phone"].map((k) => fld(k, L)).join(", "),
    cli_contact: (L) => ["cli_contact_name", "cli_contact_email", "cli_contact_phone"].map((k) => fld(k, L)).join(", "),
    cli_emergency: (L) => ["cli_emergency_name", "cli_emergency_phone"].map((k) => fld(k, L)).join(", "),
    cli_billing: (L) => L === "el"
      ? `${fld("cli_name", L)}, ΑΦΜ ${fld("cli_afm", L)}, ΔΟΥ ${fld("cli_doy", L)}, ${fld("cli_address", L)}, ${fld("cli_billing_email", L)}`
      : `${fld("cli_name", L)}, VAT No. ${fld("cli_afm", L)}, Tax Office ${fld("cli_doy", L)}, ${fld("cli_address", L)}, ${fld("cli_billing_email", L)}`,
    blank: () => "……………………",
    services_table: (L) => {
      const el = L === "el";
      const rows = [el ? "| Υπηρεσία | Κατηγορία | Ποσότητα | Τιμή μονάδας (€) | Ποσό (€) |" : "| Service | Category | Quantity | Unit price (€) | Amount (€) |",
        "| --- | --- | --- | --- | --- |"];
      for (const l of v.services) rows.push(`| ${md(l.name[L])} | ${SERVICE_CATS[l.cat][L]} | ${qtyCell(l.qty, l.unit, L)} | ${fmtMoney(l.price, L)} | ${fmtMoney(l.amount, L)} |`);
      rows.push(`| **${el ? "Σύνολο" : "Total"}** |  |  |  | **${fmtMoney(v.fee_net, L)}** |`);
      return rows.join("\n");
    },
    inst_clause: (L) => {
      const n = v.n_inst, w = (L === "el" ? WORDS.fem : WORDS.en)[n];
      if (L === "el") {
        const tail = n === 11 ? "Κατά τον 12ο μήνα δεν εκδίδεται τιμολόγιο." : n === 10 ? "Κατά τον 11ο και τον 12ο μήνα δεν εκδίδεται τιμολόγιο."
          : `Κατά τους μήνες ${n + 1}–${TERM} δεν εκδίδεται τιμολόγιο.`;
        return `Η αμοιβή καταβάλλεται σε ${w} (${n}) ισόποσες μηνιαίες δόσεις, που τιμολογούνται κατά τους ${w} (${n}) πρώτους μήνες από την Ημερομηνία Έναρξης. ${tail}`;
      }
      const tail = n === 11 ? "No invoice is issued in the 12th month." : n === 10 ? "No invoice is issued in the 11th and 12th months."
        : `No invoice is issued in months ${n + 1}–${TERM}.`;
      return `The fee is payable in ${w} (${n}) equal monthly instalments, invoiced in the first ${w} (${n}) months from the Start Date. ${tail}`;
    },
    inst_table: (L) => {
      const n = v.n_inst, net = v.fee_net / n, vat = v.fee_vat / n, el = L === "el";
      const rows = [el ? `| Δόση | Ημερομηνία τιμολόγησης | Καθαρή αξία (€) | ΦΠΑ ${v.vat_rate}% (€) | Σύνολο (€) |` : `| Instalment | Invoice date | Net (€) | VAT ${v.vat_rate}% (€) | Total (€) |`,
        "| --- | --- | --- | --- | --- |"];
      for (let i = 1; i <= n; i++) {
        const date = i === 1 ? (el ? "Ημερομηνία Έναρξης" : "Start Date") : v.start_date ? fmtDate(addMonths(v.start_date, i - 1)) : (el ? "\\[ημερομηνία\\]" : "\\[date\\]");
        rows.push(`| ${el ? `${i}η` : ordEn(i)} | ${date} | ${fmtMoney(net, L)} | ${fmtMoney(vat, L)} | ${fmtMoney(net + vat, L)} |`);
      }
      rows.push(`| **${el ? "Σύνολο" : "Total"}** |  | **${fmtMoney(v.fee_net, L)}** | **${fmtMoney(v.fee_vat, L)}** | **${fmtMoney(v.fee_total, L)}** |`);
      return rows.join("\n");
    },
  };
  return (k, L) => (special[k] ? special[k](L) : BY[k] ? fld(k, L) : null);
}

function fill(template, v) {
  const r = renderers(v), problems = [];
  const at = template.indexOf("\n## Μέρος Α – Ελληνικό κείμενο"), bt = template.indexOf("\n## Part B – English text");
  if (at < 0 || bt < at) throw new Error("the template does not have Part A followed by Part B");
  const sub = (txt, L) => txt
    .replace(/^\{\{\?(\w+)\}\}(.*)\n/gm, (m, k, rest) => {
      if (!BY[k] || BY[k].type !== "bool") { problems.push(`unknown condition ${k}`); return m; }
      return v[k] ? `${rest}\n` : "";
    })
    .replace(/\{\{(\w+)\}\}/g, (m, k) => { const s = r(k, L); if (s === null) { problems.push(`unknown field {{${k}}}`); return m; } return s; });
  const out = template.slice(0, at) + sub(template.slice(at, bt), "el") + sub(template.slice(bt), "en");
  if (problems.length) throw new Error(problems.join("; "));
  if (/\{\{|\}\}/.test(out)) throw new Error("a {{field}} was left in the filled text");
  return out;
}

// the internal fields go to the approval sheet only; the price basis of a category defaults to Annex 4,
// with the number of lines whose price differs from the catalog
function meta(v) {
  const o = {};
  for (const f of FIELDS) if (f.internal && v[f.key]) o[f.key] = v[f.key];
  for (const [id, key] of [["hosting", "basis_hosting"], ["security", "basis_security"], ["consulting", "basis_consulting"]]) {
    const ls = (v.services || []).filter((l) => l.cat === id);
    if (o[key] || !ls.length) continue;
    const off = ls.filter((l) => l.list_price === null || l.list_price !== l.price).length;
    o[key] = off ? `Παράρτημα 4· ${off} ${off === 1 ? "γραμμή" : "γραμμές"} με τιμή εκτός καταλόγου` : "Τιμές καταλόγου (Παράρτημα 4)";
  }
  return o;
}

module.exports = { FIELDS, validate, validateCatalog, validateTemplate, TEMPLATE_KEYS, NOT_TEMPLATE_KEYS, fill, meta, fmtDate, isoDate, localToday, money, fmtMoney, afmOk, ibanOk, addMonths, parseDate, SERVICE_CATS, SERVICE_UNITS, PENTEST_TYPES, LEAK_WORDS_FILE };

if (require.main === module) {
  const [tpl, vals, ...rest] = process.argv.slice(2);
  if (!tpl || !vals) { console.error("usage: fill.js <template.md> <values.json> [--final]"); process.exit(2); }
  const { errors, warnings, v } = validate(JSON.parse(fs.readFileSync(vals, "utf8")), rest.includes("--final"));
  for (const w of warnings) console.error("warning:", w);
  if (errors.length) { for (const e of errors) console.error(`${e.label}: ${e.msg}`); process.exit(1); }
  process.stdout.write(fill(fs.readFileSync(tpl, "utf8"), v));
}
