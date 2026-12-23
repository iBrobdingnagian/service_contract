#!/usr/bin/env node
// Builds the client copy of the services agreement and the internal approval sheet
// from the Markdown export of the Claude Doc.
// Usage: NODE_PATH=<dir with docx+marked> node build_contract.js <export.md> <outdir> [--final]
//   --final refuses to build while any [placeholder] is left and drops the draft label.
"use strict";
const fs = require("fs");
const path = require("path");
const { marked } = require("marked");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, BorderStyle, Header, Footer, PageNumber,
  LevelFormat, Tab, TabStopType, VerticalAlign,
} = require("docx");

const ARGS = process.argv.slice(2);
const [SRC, OUTDIR] = ARGS.filter((a) => !a.startsWith("--"));
if (!SRC || !OUTDIR || ARGS.filter((a) => !a.startsWith("--")).length !== 2 || ARGS.some((a) => a.startsWith("--") && a !== "--final" && !a.startsWith("--no=") && !/^--expect=(lump|instalments)$/.test(a) && !/^--date=\d{4}-\d{2}-\d{2}$/.test(a) && !/^--meta=.+/.test(a))) {
  console.error("usage: build_contract.js <export.md> <outdir> [--no=<contract number>] [--expect=lump|instalments] [--date=YYYY-MM-DD] [--meta=<internal.json>] [--final]"); process.exit(2);
}
const FINAL = ARGS.includes("--final");
const NO_ARG = ARGS.find((a) => a.startsWith("--no="));
const CONTRACT_NO = NO_ARG ? NO_ARG.slice(5).trim() : "[●]";
const EXPECT = (ARGS.find((a) => a.startsWith("--expect=")) || "").slice(9) || null;
const VERSION = FINAL ? "v1.0" : "Σχέδιο v1.0";
const VERSION_EN = FINAL ? "v1.0" : "Draft v1.0";
function fail(msg) { console.error("BUILD REFUSED: " + msg); process.exit(1); }

// cover date: the signing date when given (--date), else the day of the build
const DATE_ARG = (ARGS.find((a) => a.startsWith("--date=")) || "").slice(7);
const today = new Date();
let DATE = `${String(today.getDate()).padStart(2, "0")}.${String(today.getMonth() + 1).padStart(2, "0")}.${today.getFullYear()}`;
if (DATE_ARG) {
  const [y, m, d] = DATE_ARG.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) fail(`--date=${DATE_ARG} is not a real date`);
  DATE = `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
}
// internal approval-sheet values (never in the contract): revenue centre, contract owner, price basis per service
const META_KEYS = ["revenue_center", "contract_owner", "basis_hosting", "basis_security", "basis_consulting"];
const META_ARG = (ARGS.find((a) => a.startsWith("--meta=")) || "").slice(7);
const META = {};
if (META_ARG) {
  let m;
  try { m = JSON.parse(fs.readFileSync(META_ARG, "utf8")); } catch (e) { fail(`--meta: cannot read ${META_ARG} as JSON`); }
  if (!m || typeof m !== "object" || Array.isArray(m)) fail("--meta must hold a JSON object");
  for (const [k, v] of Object.entries(m)) {
    if (!META_KEYS.includes(k)) fail(`--meta: unknown key ${k}`);
    if (typeof v !== "string" || v.length > 300 || /[\r\n\t]/.test(v)) fail(`--meta: ${k} must be one line of text, at most 300 characters`);
    if (v.trim()) META[k] = v.trim();
  }
}
// a value the sheet does not have: [●] in a draft, a line to fill in by hand on the final sheet
const BLANK = FINAL ? "……………………" : "[●]";

// ---------- parse ----------
const md = fs.readFileSync(SRC, "utf8");
const tokens = marked.lexer(md);

const PART_A = "Μέρος Α – Ελληνικό κείμενο";
const PART_B = "Part B – English text";
const INTERNAL = "Notes before signing";
const parts = { A: [], B: [] };
const ORDER = [INTERNAL, PART_A, PART_B];
let current = null; let seen = []; let h1 = 0;
for (const t of tokens) {
  if (t.type === "heading" && t.depth === 1) {
    if (h1++ || seen.length) fail(`H1 "${t.text}" is allowed only once, as the title before all sections`);
    continue;
  }
  if (t.type === "heading" && t.depth === 2) {
    const h = t.text.trim();
    seen.push(h);
    if (seen.join("|") !== ORDER.slice(0, seen.length).join("|")) fail(`sections must be exactly "${ORDER.join('" → "')}", each once; found "${seen.join('" → "')}"`);
    if (h === PART_A) current = "A";
    else if (h === PART_B) current = "B";
    else if (h === INTERNAL) current = "SKIP";
    else fail(`unknown section heading "${h}" (fail closed: only "${PART_A}", "${PART_B}" and "${INTERNAL}" are allowed)`);
    continue;
  }
  if (t.type === "heading" && t.depth > 3) fail(`unexpected heading level ${t.depth}: ${t.text}`);
  if (current === "A" || current === "B") parts[current].push(t);
}
if (h1 !== 1) fail("the export must start with exactly one H1 title");
if (seen.join("|") !== ORDER.join("|")) fail(`sections found: "${seen.join('" → "')}"; expected "${ORDER.join('" → "')}"`);

const H3_RULES = {
  A: { article: /^Άρθρο (\d+) – .+$/, annex: /^Παράρτημα (\d) – .+$/ },
  B: { article: /^Article (\d+) – .+$/, annex: /^Annex (\d) – .+$/ },
};
for (const p of ["A", "B"]) {
  const h3 = parts[p].filter((t) => t.type === "heading" && t.depth === 3).map(htext);
  const arts = h3.filter((h) => H3_RULES[p].article.test(h)).map((h) => +h.match(H3_RULES[p].article)[1]);
  const anx = h3.filter((h) => H3_RULES[p].annex.test(h)).map((h) => +h.match(H3_RULES[p].annex)[1]);
  if (arts.length + anx.length !== h3.length) fail(`Part ${p}: unexpected heading among ${JSON.stringify(h3)}`);
  if (arts.join() !== "1,2,3,4,5,6,7,8,9,10,11,12") fail(`Part ${p}: articles are ${arts.join()}`);
  if (anx.join() !== "1,2,3,4") fail(`Part ${p}: annexes are ${anx.join()}`);
}

function decode(s) {
  return s.replace(/&#(\d+);/g, (_, n) => { const c = +n; if (c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff)) fail(`bad character entity &#${n};`); return String.fromCodePoint(c); })
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
// inline tokens -> [{text, bold}]
function inl(toks, bold = false, out = []) {
  for (const t of toks || []) {
    if (t.type === "strong") inl(t.tokens, true, out);
    else if (t.type === "em") inl(t.tokens, bold, out);
    else if (t.type === "text" && t.tokens) inl(t.tokens, bold, out);
    else if (t.type === "text" || t.type === "escape" || t.type === "codespan") out.push({ text: decode(t.text), bold });
    else if (t.type === "link" && /^mailto:/.test(t.href)) out.push({ text: decode(t.text), bold });
    else if (t.type === "link") fail("web link found in contract text: " + t.raw);
    else if (t.type === "br") out.push({ text: " ", bold });
    else if (t.type === "html") fail("raw HTML found in contract text: " + t.raw);
    else fail(`unsupported inline token ${t.type}: ${t.raw}`);
  }
  const joined = out.map((o) => o.text).join("");
  if (/https?:|www\.|claude\.ai/i.test(joined)) fail("web address found in contract text: " + joined);
  return out;
}
function plain(segs) { return segs.map((s) => s.text).join(""); }
function htext(t) { return plain(inl(t.tokens)); }

// ---------- parity A/B ----------
function stats(p) {
  const s = { clauses: 0, subheads: 0, bullets: 0, tableRows: 0, placeholders: 0, h3: 0 };
  for (const t of parts[p]) {
    if (t.type === "heading") s.h3++;
    if (t.type === "paragraph") {
      const segs = inl(t.tokens); const txt = plain(segs);
      if (/^\d+\.\d+\s/.test(txt)) { if (segs.length === 1 && segs[0].bold) s.subheads++; else s.clauses++; }
    }
    if (t.type === "list") s.bullets += t.items.length;
    if (t.type === "table") s.tableRows += t.rows.length + 1;
  }
  const raw = parts[p].map((t) => t.raw).join("\n").replace(/\\\[/g, "[").replace(/&#91;/g, "[");
  s.placeholders = (raw.match(/\[/g) || []).length;
  return s;
}
function blocks(p) {
  const out = [];
  for (const t of parts[p]) {
    if (t.type === "heading" || t.type === "paragraph") out.push(plain(inl(t.tokens)));
    else if (t.type === "list") t.items.forEach((i) => out.push(plain(inl(i.tokens))));
    else if (t.type === "table") [t.header, ...t.rows].forEach((r) => r.forEach((c) => out.push(plain(inl(c.tokens)))));
  }
  return out;
}
// one canonical form per number: thousands separators dropped, decimal point kept, trailing decimal zeros dropped.
// Greek: 5.000,00 / 99,9 / clause 12.10; English: 5,000.00 / 99.9 / clause 12.10
function canon(n, loc) {
  let t = n;
  if (loc === "el") t = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  else t = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, "") : t;
  if (/,/.test(t)) return "?" + n;              // a separator this locale does not use: never equal
  return t.replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}
const numsOf = (txt, loc) => (txt.match(/\d+(?:[.,]\d+)*/g) || []).map((n) => canon(n, loc)).join(" ");
{
  const other = [...blocks("A"), ...blocks("B")].find((t) => /(?![0-9])\p{Nd}|\p{No}|\p{Nl}/u.test(t));
  if (other) fail(`digits other than 0-9 in the text (the number checks read only 0-9): ${other.slice(0, 120)}`);
  const ba = blocks("A"), bb = blocks("B");
  if (ba.length !== bb.length) fail(`Part A has ${ba.length} blocks, Part B ${bb.length}`);
  const bad = ba.map((a, i) => [a, bb[i]]).filter(([a, b]) => numsOf(a, "el") !== numsOf(b, "en"));
  if (bad.length) fail(`numbers differ between Greek and English in ${bad.length} block(s), first:\n  A: ${bad[0][0]}\n  B: ${bad[0][1]}`);
}
const sA = stats("A"), sB = stats("B");
if (JSON.stringify(sA) !== JSON.stringify(sB)) fail(`Part A and Part B do not match: A=${JSON.stringify(sA)} B=${JSON.stringify(sB)}`);
console.log("parity ok", JSON.stringify(sA));

// ---------- facts for the summary (taken from the clauses, never typed here) ----------
const textOf = (p) => parts[p].map((t) => (t.type === "table"
  ? [t.header, ...t.rows].map((r) => r.map((c) => plain(inl(c.tokens))).join(" | ")).join("\n")
  : t.type === "list" ? t.items.map((i) => plain(inl(i.tokens))).join("\n")
  : t.tokens ? plain(inl(t.tokens)) : "")).join("\n");
const TA = textOf("A"), TB = textOf("B");

// ---------- payment mode, read from clause 5.3 (the text is the only source) ----------
const LUMP_A = /^5\.3 Η αμοιβή καταβάλλεται εφάπαξ\. Ο Πάροχος εκδίδει ένα τιμολόγιο για το συνολικό ποσό του Άρθρου 5\.1 κατά την Ημερομηνία Έναρξης\./m;
const INST_A = /^5\.3 Η αμοιβή καταβάλλεται σε .+? ισόποσες μηνιαίες δόσεις/m;
const LUMP_B = /^5\.3 The fee is payable in a single payment\. The Provider issues one invoice for the full amount under Article 5\.1 on the Start Date\./m;
const INST_B = /^5\.3 The fee is payable in .+? equal monthly instalments/m;
function modeOf(txt, L, I, p) {
  const l = L.test(txt), i = I.test(txt);
  if (l === i) fail(`Part ${p}: clause 5.3 matches ${l ? "both" : "neither"} of the known payment wordings (single payment / equal monthly instalments)`);
  return l ? "lump" : "instalments";
}
for (const [p, txt] of [["A", TA], ["B", TB]]) {
  const n = (txt.match(/^5\.3 /gm) || []).length;
  if (n !== 1) fail(`Part ${p}: ${n} paragraphs start with clause number 5.3; exactly one is allowed`);
}
const MODE = modeOf(TA, LUMP_A, INST_A, "A");
if (modeOf(TB, LUMP_B, INST_B, "B") !== MODE) fail("Greek and English clause 5.3 set different payment modes");
if (EXPECT && EXPECT !== MODE) fail(`--expect=${EXPECT}, but the source is the ${MODE} version`);
function article5Tables(p, a5, a6) {
  const i5 = parts[p].findIndex((t) => t.type === "heading" && a5.test(htext(t)));
  const i6 = parts[p].findIndex((t) => t.type === "heading" && a6.test(htext(t)));
  return parts[p].slice(i5 + 1, i6).filter((t) => t.type === "table").length;
}
if (MODE === "lump") {
  // accents, case and final sigma folded, so ΔΟΣΕΙΣ and a decomposed δόσεις are found, but not επιδόσεων
  const fold = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ");
  const left = fold(TA + "\n" + TB).match(/(?<![\p{L}\p{N}])δοσ(?:η|ησ|εισ|εων)(?![\p{L}\p{N}])|\binstal+ments?\b/gu);
  if (left) fail(`single-payment version still has instalment wording: ${[...new Set(left)].join(", ")}`);
  if (article5Tables("A", /^Άρθρο 5 /, /^Άρθρο 6 /) || article5Tables("B", /^Article 5 /, /^Article 6 /)) fail("single-payment version still has a table in Article 5");
}
function grab(txt, re, what) { const m = txt.match(re); if (!m) fail(`cannot find ${what} in the contract text`); return m; }
const fa = {
  fee: grab(TA, /5\.1 [^\n]*?ορίζεται σε (\S+) €, πλέον ΦΠΑ (\d+)% ποσού (\S+) €, δηλαδή συνολικά (\S+) €/, "5.1 fee (A)"),
  term: grab(TA, /6\.1 [^\n]*?για (.+?) μήνες/, "6.1 term (A)")[1],
  inst: MODE === "instalments" ? grab(TA, /5\.3 Η αμοιβή καταβάλλεται σε (.+?) ισόποσες μηνιαίες δόσεις/, "5.3 instalments (A)")[1] : null,
  days: grab(TA, MODE === "lump" ? /5\.4 Το τιμολόγιο εξοφλείται εντός (\S+) ημερών/ : /5\.4 Κάθε δόση εξοφλείται εντός (\S+) ημερών/, "5.4 days (A)")[1],
  cap: grab(TA, /10\.2 [^\n]*?ποσό των (\S+) €/, "10.2 cap (A)")[1],
  conf: grab(TA, /7\.4 [^\n]*?για (.+?) έτη/, "7.4 confidentiality (A)")[1],
  courts: grab(TA, /12\.1 [^\n]*?τα δικαστήρια (\S+)\./, "12.1 courts (A)")[1],
  sla: grab(TA, /διαθεσιμότητας hosting: (\S+?)%/, "Annex 1 SLA (A)")[1],
  prevail: grab(TA, /12\.7 [^\n]*?υπερισχύει το (\S+) κείμενο/, "12.7 (A)")[1],
  start: grab(TA, /6\.1 Η Σύμβαση ισχύει από την (.+?) \(η «Ημερομηνία Έναρξης»\)/, "6.1 start date (A)")[1],
  split: grab(TA, /5\.2 [^\n]*?Hosting (\S+) €, Security Assessment (\S+) €, Consulting (\S+) €\./, "5.2 split (A)").slice(1),
};
const fb = {
  fee: grab(TB, /5\.1 [^\n]*?is €(\S+), plus (\d+)% VAT of €(\S+), i\.e\. €(\S+) in total/, "5.1 fee (B)"),
  term: grab(TB, /6\.1 [^\n]*?for (.+?) months/, "6.1 term (B)")[1],
  inst: MODE === "instalments" ? grab(TB, /5\.3 The fee is payable in (.+?) equal monthly instalments/, "5.3 instalments (B)")[1] : null,
  days: grab(TB, MODE === "lump" ? /5\.4 The invoice is payable within (\S+) days/ : /5\.4 Each instalment is payable within (\S+) days/, "5.4 days (B)")[1],
  cap: grab(TB, /10\.2 [^\n]*?limited to €(\S+?)\.(?:\s|$)/, "10.2 cap (B)")[1],
  conf: grab(TB, /7\.4 [^\n]*?for (.+?) years/, "7.4 confidentiality (B)")[1],
  courts: grab(TB, /12\.1 [^\n]*?The courts of (\S+) have/, "12.1 courts (B)")[1],
  sla: grab(TB, /availability target: (\S+?)%/, "Annex 1 SLA (B)")[1],
  prevail: grab(TB, /12\.7 [^\n]*?the (\S+) text prevails/, "12.7 (B)")[1],
  start: grab(TB, /6\.1 This Agreement is effective from (.+?) \(the “Start Date”\)/, "6.1 start date (B)")[1],
  split: grab(TB, /5\.2 [^\n]*?Hosting €(\S+), Security assessment €(\S+), Consulting €(\S+?)\.(?:\s|$)/, "5.2 split (B)").slice(1),
};
// amounts in integer cents; Greek 50.000,00 and English 50,000.00 are the same amount
function cents(s, loc) {
  const t = s.replace(/[[\]\s€]/g, "");
  const re = loc === "el" ? /^\d{1,3}(\.\d{3})*,\d{2}$/ : /^\d{1,3}(,\d{3})*\.\d{2}$/;
  if (!re.test(t)) fail(`not an amount in ${loc} format: "${s}"`);
  return Number(t.replace(/[.,]/g, ""));
}
function count(s, what) { const m = s.match(/\((\d+)\)/); if (!m) fail(`no number in brackets in ${what}: "${s}"`); return Number(m[1]); }
function pct(s, loc) { const t = s.replace(/[[\]]/g, ""); const v = Number(loc === "el" ? t.replace(",", ".") : t); if (!Number.isFinite(v) || (loc === "el" && t.includes("."))) fail(`bad percentage "${s}"`); return v; }
const FEE = [1, 3, 4].map((i) => cents(fa.fee[i], "el"));
[1, 3, 4].forEach((i, k) => { if (FEE[k] !== cents(fb.fee[i], "en")) fail(`5.1 differs between languages: ${fa.fee[i]} vs ${fb.fee[i]}`); });
if (fa.fee[2] !== fb.fee[2]) fail(`5.1 VAT rate differs: ${fa.fee[2]} vs ${fb.fee[2]}`);
if (FEE[0] + FEE[1] !== FEE[2]) fail(`5.1: net + VAT ≠ total`);
if ((FEE[0] * Number(fa.fee[2])) % 100 !== 0 || (FEE[0] * Number(fa.fee[2])) / 100 !== FEE[1]) fail(`5.1: VAT is not exactly ${fa.fee[2]}% of the net fee`);
if (cents(fa.cap, "el") !== cents(fb.cap, "en")) fail(`10.2 differs: ${fa.cap} vs ${fb.cap}`);
if (pct(fa.sla, "el") !== pct(fb.sla, "en")) fail(`Annex 1 SLA differs: ${fa.sla} vs ${fb.sla}`);
if (fa.days !== fb.days) fail(`5.4 differs: ${fa.days} vs ${fb.days}`);
// start date: dd.mm.yyyy, the same in both texts, or a placeholder in both
const START_PH = (s) => /^\[[^\]]*\]$/.test(s.replace(/\\/g, ""));
const START = START_PH(fa.start) ? null : fa.start;
if (START_PH(fa.start) !== START_PH(fb.start) || (START && (fa.start !== fb.start || !/^\d{2}\.\d{2}\.\d{4}$/.test(START))))
  fail(`6.1 start date must be dd.mm.yyyy and the same in both texts: "${fa.start}" / "${fb.start}"`);
const START_D = START ? (() => {
  const [d, m, y] = START.split(".").map(Number), t = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) fail(`6.1 start date ${START} is not a real date (2000–2100)`);
  return { y, m, d };
})() : null;
// invoice date of instalment i (1-based): the Start Date plus i-1 months, the day clamped to the month's end
function instDate(i) {
  const idx = START_D.m - 1 + i - 1, y = START_D.y + Math.floor(idx / 12), m = (idx % 12) + 1;
  const d = Math.min(START_D.d, new Date(Date.UTC(y, m, 0)).getUTCDate());
  return `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
}
// 5.2 split: three amounts that add up to the net fee, the same in both texts, or placeholders in both
const SPLIT_PH = fa.split.map(START_PH);
if (SPLIT_PH.some((x, i) => x !== START_PH(fb.split[i])) || (SPLIT_PH.some(Boolean) && !SPLIT_PH.every(Boolean))) fail("5.2: fill in all three amounts in both texts, or none");
const SPLIT = SPLIT_PH[0] ? null : fa.split.map((s, i) => { const c = cents(s, "el"); if (c !== cents(fb.split[i], "en")) fail(`5.2 differs between languages: ${s} vs ${fb.split[i]}`); return c; });
if (SPLIT && SPLIT.reduce((a, c) => a + c, 0) !== FEE[0]) fail("5.2: the three amounts do not add up to the net fee of 5.1");
// Annex 4: each line is quantity × unit price, the lines add up to 5.1, each category to its 5.2 amount, both texts alike
const A4 = {
  A: { annex: "Παράρτημα 4 – Ανάλυση αμοιβής", total: "Σύνολο", loc: "el", cats: ["Hosting", "Security Assessment", "Consulting"],
       head: ["Υπηρεσία", "Κατηγορία", "Ποσότητα", "Τιμή μονάδας (€)", "Ποσό (€)"],
       units: { "μήνας": "month", "μήνες": "month", "ώρα": "hour", "ώρες": "hour", "έτος": "year", "έτη": "year", "(εφάπαξ)": "once", "φορές": "once" } },
  B: { annex: "Annex 4 – Fee breakdown", total: "Total", loc: "en", cats: ["Hosting", "Security assessment", "Consulting"],
       head: ["Service", "Category", "Quantity", "Unit price (€)", "Amount (€)"],
       units: { month: "month", months: "month", hour: "hour", hours: "hour", year: "year", years: "year", "(one-off)": "once", times: "once" } },
};
// the same limits as the form: a month or a year never exceeds the 12-month term
const A4_MAX = { month: 12, hour: 10000, year: 1, once: 100 }, A4_PRICE = 1000000000;
const annex4 = {};
for (const p of ["A", "B"]) {
  const R = A4[p], cellT = (c) => plain(inl(c.tokens));
  const toks = parts[p];
  const at = toks.findIndex((t) => t.type === "heading" && t.depth === 3 && htext(t) === R.annex);
  if (at < 0) fail(`Annex 4 (Part ${p}): heading "${R.annex}" not found`);
  const tables = toks.map((t, i) => [t, i]).filter(([t]) => t.type === "table" && cellT(t.header[0]) === R.head[0]);
  if (tables.length !== 1) fail(`Annex 4 (Part ${p}): ${tables.length} fee breakdown tables found, expected 1`);
  const [table, ti] = tables[0];
  if (ti < at) fail(`Annex 4 (Part ${p}): the fee breakdown table is not inside Annex 4`);
  if (JSON.stringify(table.header.map(cellT)) !== JSON.stringify(R.head)) fail(`Annex 4 (Part ${p}): the table head is not ${R.head.join(" | ")}`);
  const rows = table.rows.map((r) => r.map(cellT));
  const tot = rows.pop();
  if (!tot || tot[0] !== R.total || rows.some((r) => r[0] === R.total)) fail(`Annex 4 (Part ${p}): the last row must be the only ${R.total} row`);
  if (!rows.length) fail(`Annex 4 (Part ${p}): no service lines`);
  if (!SPLIT) fail(`Annex 4 (Part ${p}): lists services but clause 5.2 has no amounts`);
  const sums = [0, 0, 0];
  annex4[p] = rows.map((r, i) => {
    const cat = R.cats.indexOf(r[1]);
    if (cat < 0) fail(`Annex 4 (Part ${p}) line ${i + 1}: category "${r[1]}" is not one of the 5.2 terms`);
    const m = r[2].match(/^(\d{1,6}) (.+)$/);
    const unit = m && Object.hasOwn(R.units, m[2]) ? R.units[m[2]] : null;
    if (!unit) fail(`Annex 4 (Part ${p}) line ${i + 1}: quantity "${r[2]}" is not a number and a known unit`);
    const qty = Number(m[1]), price = cents(r[3], R.loc), amount = cents(r[4], R.loc);
    if (qty < 1 || qty > A4_MAX[unit]) fail(`Annex 4 (Part ${p}) line ${i + 1}: quantity ${qty} outside 1–${A4_MAX[unit]} for ${unit}`);
    if ((unit === "once") !== /^\d+ (\(εφάπαξ\)|\(one-off\))$/.test(r[2]) && qty === 1) fail(`Annex 4 (Part ${p}) line ${i + 1}: one-off quantity "${r[2]}"`);
    if (price < 1 || price > A4_PRICE || qty * price !== amount) fail(`Annex 4 (Part ${p}) line ${i + 1}: ${qty} × ${r[3]} ≠ ${r[4]}`);
    sums[cat] += amount;
    return { cat, qty, unit, price, amount };
  });
  if (tot.slice(1, 4).some((c) => c !== "")) fail(`Annex 4 (Part ${p}): the total row has text outside the amount column`);
  if (cents(tot[4], R.loc) !== FEE[0] || sums.reduce((a, c) => a + c, 0) !== FEE[0]) fail(`Annex 4 (Part ${p}): the lines do not add up to the net fee of 5.1`);
  sums.forEach((c, i) => { if (c !== SPLIT[i]) fail(`Annex 4 (Part ${p}): the ${R.cats[i]} lines add up to ${c} cents, clause 5.2 says ${SPLIT[i]}`); });
}
if (annex4.A.length !== annex4.B.length || annex4.A.some((l, i) => JSON.stringify(l) !== JSON.stringify(annex4.B[i])))
  fail("Annex 4: the Greek and English lines differ (category, quantity, unit, price or amount)");
const TERM = count(fa.term, "6.1"); if (TERM !== count(fb.term, "6.1 (B)")) fail("6.1 term differs between languages");
function instTableOf(p, head, rowRe, totalRe, loc) {
  const t = parts[p].find((x) => x.type === "table" && head.test(plain(inl(x.header[0].tokens))));
  if (!t) fail(`instalment table not found in Part ${p}`);
  const cell = (r, i) => plain(inl(r[i].tokens));
  const rate = plain(inl(t.header[3].tokens)).match(/(\d+)\s*%/);
  if (!rate || rate[1] !== fa.fee[2]) fail(`Part ${p}: VAT column header "${plain(inl(t.header[3].tokens))}" does not show the ${fa.fee[2]}% of clause 5.1`);
  const rows = t.rows.filter((r) => rowRe.test(cell(r, 0)));
  const tot = t.rows.filter((r) => totalRe.test(cell(r, 0)));
  if (rows.length + tot.length !== t.rows.length || tot.length !== 1) fail(`Part ${p}: unexpected rows in the instalment table`);
  const R = rows.map((r) => ({ label: cell(r, 0), date: cell(r, 1), net: cents(cell(r, 2), loc), vat: cents(cell(r, 3), loc), gross: cents(cell(r, 4), loc), raw: [2, 3, 4].map((i) => cell(r, i)) }));
  const T = { net: cents(cell(tot[0], 2), loc), vat: cents(cell(tot[0], 3), loc), gross: cents(cell(tot[0], 4), loc) };
  return { R, T };
}
let IA;
if (MODE === "instalments") {
  const N_CLAUSE = count(fa.inst, "5.3"); if (N_CLAUSE !== count(fb.inst, "5.3 (B)")) fail("5.3 instalment count differs between languages");
  IA = instTableOf("A", /^Δόση$/, /^\d+η$/, /^Σύνολο$/, "el");
  const IB = instTableOf("B", /^Instalment$/, /^\d+(st|nd|rd|th)$/, /^Total$/, "en");
  const sum = (R, k) => R.reduce((a, r) => a + r[k], 0);
  for (const [p, I] of [["A", IA], ["B", IB]]) {
    if (I.R.length !== N_CLAUSE) fail(`Part ${p}: ${I.R.length} instalment rows, clause 5.3 says ${N_CLAUSE}`);
    I.R.forEach((r) => { if (r.net + r.vat !== r.gross) fail(`Part ${p} ${r.label}: net + VAT ≠ total`); });
    if (I.R.some((r) => r.gross !== I.R[0].gross || r.net !== I.R[0].net)) fail(`Part ${p}: instalments are not equal (clause 5.3 says equal)`);
    for (const [k, i] of [["net", 0], ["vat", 1], ["gross", 2]]) {
      if (sum(I.R, k) !== FEE[i]) fail(`Part ${p}: instalment ${k} sum ${sum(I.R, k)} ≠ clause 5.1 ${FEE[i]} (cents)`);
      if (I.T[k] !== FEE[i]) fail(`Part ${p}: total row ${k} ≠ clause 5.1`);
    }
  }
  IA.R.forEach((r, i) => { if (r.gross !== IB.R[i].gross || r.net !== IB.R[i].net) fail(`instalment ${i + 1} differs between languages`); });
  // invoice dates: the Start Date in row 1, then computed from 6.1; placeholders only while 6.1 has no date
  for (const [p, I, first, ph] of [["A", IA, "Ημερομηνία Έναρξης", "[ημερομηνία]"], ["B", IB, "Start Date", "[date]"]]) {
    I.R.forEach((r, i) => {
      const want = i === 0 ? first : START ? instDate(i + 1) : ph;
      if (r.date !== want) fail(`Part ${p} ${r.label}: invoice date "${r.date}", expected "${want}"`);
    });
  }
} else {
  // one invoice for the whole fee on the Start Date (clause 5.3)
  IA = { R: [{ label: "Εφάπαξ", date: "Ημερομηνία Έναρξης", net: FEE[0], vat: FEE[1], gross: FEE[2], raw: [fa.fee[1], fa.fee[3], fa.fee[4]] }] };
}
const instRows = IA.R;
const [instNet, instVat, instTotal] = IA.R[0].raw;
const nInst = IA.R.length;
const party = (re, what) => { const p = parts.A.find((t) => t.type === "paragraph" && re.test(t.raw)); if (!p) fail(what); return plain(inl(p.tokens)).match(/«([^»]+)»/)[1]; };
const PROVIDER = party(/^\*\*\(α\)\*\*/, "party (α) not found");
const CLIENT = party(/^\*\*\(β\)\*\*/, "party (β) not found");
const partyB = (re, nameRe, what) => {
  const p = parts.B.find((t) => t.type === "paragraph" && re.test(t.raw)); if (!p) fail(what);
  const m = plain(inl(p.tokens)).match(nameRe); if (!m) fail(`${what}: name not found`); return m[1].trim();
};
// Both texts name the Provider by its trade name followed by its Greek registered name: «trade» registered (Part A),
// trade registered (Part B). Each of the two names is the same in both texts; one that is still open (a draft without
// provider details) is a placeholder in both, each text showing its own.
const isPh = (s) => /^\[[^\]]*\]$/.test(s);
const provRegA = (() => {
  const p = parts.A.find((t) => t.type === "paragraph" && /^\*\*\(α\)\*\*/.test(t.raw));
  const m = plain(inl(p.tokens)).match(/» (.+?), με έδρα /); if (!m) fail("party (α): the registered name after the trade name was not found");
  return m[1].trim();
})();
const provB = partyB(/^\*\*\(a\)\*\*/, /^\(a\) the limited partnership (.+?), with its registered office/, "party (a) of Part B");
const provSplitB = isPh(PROVIDER) ? provB.match(/^(\[[^\]]*\]) (.+)$/) : provB.startsWith(PROVIDER + " ") ? [provB, PROVIDER, provB.slice(PROVIDER.length + 1)] : null;
if (!provSplitB || (isPh(provRegA) ? !isPh(provSplitB[2]) : provSplitB[2] !== provRegA))
  fail(`Provider name differs (the same trade name and registered name in both texts, or a placeholder in both): Part A «${PROVIDER}» ${provRegA}, Part B "${provB}"`);
const PROVIDER_EN = provSplitB[1];
const CLIENT_EN = partyB(/^\*\*\(b\)\*\*/, /^\(b\) the company (.+?), with its registered office/, "party (b) of Part B");
if (isPh(CLIENT) !== isPh(CLIENT_EN) || (!isPh(CLIENT) && CLIENT !== CLIENT_EN))
  fail(`Client name must be the same registered name in both texts (or a placeholder in both): «${CLIENT}» / "${CLIENT_EN}"`);
if (fa.prevail !== "ελληνικό" || fb.prevail !== "Greek") fail(`clause 12.7 must make the Greek text prevail (found ${fa.prevail} / ${fb.prevail})`);

if (FINAL) {
  const left = (TA + TB).match(/\[[^\]]*\]/g) || [];
  if (left.length) fail(`--final: ${left.length} placeholders still open, e.g. ${left.slice(0, 5).join(", ")}`);
  if (!NO_ARG || !CONTRACT_NO || /[[\]●]/.test(CONTRACT_NO)) fail("--final needs the contract number: --no=<number>");
}

// ---------- styling ----------
const FONT = "Arial";
const NAVY = "1F3864";
const W = 9072; // A4 width 11906 - 2 x 1417 margins
const HANG = 794;
const LANG = { A: "el-GR", B: "en-GB" };
let lang = "el-GR";
const run = (text, o = {}) => new TextRun({ text, font: FONT, language: { value: lang }, ...o });
const runs = (segs, o = {}) => segs.map((s) => run(s.text, { bold: s.bold || o.bold, ...o, ...(s.bold ? { bold: true } : {}) }));
const P = (children, o = {}) => new Paragraph({ children, alignment: AlignmentType.JUSTIFIED, spacing: { after: 120, line: 276 }, ...o });

function clause(num, segs, o = {}) {
  return P([run(num, { bold: true }), new TextRun({ children: [new Tab()] }), ...runs(segs)],
    { indent: { left: HANG, hanging: HANG }, tabStops: [{ type: TabStopType.LEFT, position: HANG }], ...o });
}
function heading3(text, isAnnex) {
  const [a, ...rest] = text.split(" – ");
  return [
    new Paragraph({ children: [run(a, { bold: true, size: isAnnex ? 24 : 22, color: NAVY })], alignment: AlignmentType.CENTER,
      spacing: { before: isAnnex ? 0 : 280, after: 40 }, keepNext: true, pageBreakBefore: isAnnex }),
    new Paragraph({ children: [run(rest.join(" – "), { bold: true, size: isAnnex ? 24 : 22, color: NAVY })], alignment: AlignmentType.CENTER,
      spacing: { after: 180 }, keepNext: true }),
  ];
}
const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: "8EA0BF" };
const BORDERS = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder, insideHorizontal: cellBorder, insideVertical: cellBorder };
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NOBORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
const isNum = (s) => /^[\d.,\s€%]+$/.test(s.trim()) && /\d/.test(s);

function widths(cols, rowsText) {
  const w = cols.map((_, i) => Math.min(60, Math.max(8, ...rowsText.map((r) => (r[i] || "").length))));
  const sum = w.reduce((a, b) => a + b, 0);
  // amounts and the words of the head never break inside: such a column is at least as wide as its longest one
  const need = cols.map((_, i) => 250 + 115 * Math.max(0, ...rowsText.slice(1).map((r) => r[i] || "").filter(isNum).map((s) => s.trim().length),
    ...(rowsText[0][i] || "").split(/\s+/).map((s) => s.length)));
  const floor = need.map((n) => Math.max(cols.length <= 4 ? 1600 : 1000, n));
  let out = w.map((x, i) => Math.max(floor[i], Math.round((W * x) / sum)));
  const total = (a) => a.reduce((s, x) => s + x, 0);
  const over = total(out) - W;
  if (over > 0) {
    // take the excess from the room each column has above its floor; if the floors alone are too wide, scale them down
    const room = out.map((x, i) => x - floor[i]), free = total(room);
    out = free >= over ? out.map((x, i) => x - Math.floor((room[i] * over) / free)) : floor.map((f) => Math.floor((f * W) / total(floor)));
  }
  out[out.indexOf(Math.max(...out))] += W - total(out);   // rounding only: a few DXA
  return out;
}
function cell(children, width, o = {}) {
  return new TableCell({ width: { size: width, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 },
    verticalAlign: VerticalAlign.CENTER, children, ...o });
}
function table(header, rows, o = {}) {
  const txt = [header, ...rows].map((r) => r.map((c) => plain(c)));
  const cw = o.widths || widths(header, txt);
  const mk = (r, isHead, last) => new TableRow({ tableHeader: isHead, cantSplit: true, children: r.map((segs, i) => {
    const t = plain(segs);
    const lines = segs.length === 1 && t.includes("\n") ? t.split("\n").map((l) => [{ text: l, bold: segs[0].bold }]) : [segs];
    return cell(lines.map((ls) => new Paragraph({ children: runs(ls, { size: 19, ...(isHead ? { bold: true, color: NAVY } : {}) }),
      alignment: !isHead && i > 0 && isNum(t) ? AlignmentType.RIGHT : AlignmentType.LEFT, spacing: { after: 0 }, keepNext: !last })),
    cw[i], isHead ? { shading: { fill: "DCE3F0", type: ShadingType.CLEAR, color: "auto" } } : {});
  }) });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, borders: BORDERS,
    rows: [mk(header, true, false), ...rows.map((r, k) => mk(r, false, k === rows.length - 1))] });
}
function signatureBlock(header, rows) {
  const cw = [W / 2, W / 2];
  const line = (i) => (rows.findIndex((r) => /Υπογραφή|Signature/.test(plain(r[0]))) === i);
  const mk = (r, isHead, i) => new TableRow({ cantSplit: true, children: r.map((segs) => cell([
    ...(line(i) ? [new Paragraph({ children: [], spacing: { before: 600, after: 0 }, keepNext: true }),
      new Paragraph({ children: [run("……………………………………………")], spacing: { after: 0 }, keepNext: true })] : []),
    new Paragraph({ children: runs(segs, isHead ? { bold: true, color: NAVY } : {}), spacing: { after: 40 }, keepNext: true })], W / 2,
    { borders: { top: NONE, bottom: NONE, left: NONE, right: NONE } })) });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, borders: NOBORDERS,
    rows: [mk(header, true, -1), ...rows.map((r, i) => mk(r, false, i))] });
}

// ---------- render one part ----------
function renderPart(p) {
  lang = LANG[p];
  const out = [];
  for (let k = 0; k < parts[p].length; k++) {
    const t = parts[p][k];
    if (t.type === "space" || t.type === "hr") continue;
    if (t.type === "heading") { const h = htext(t); out.push(...heading3(h, H3_RULES[p].annex.test(h))); continue; }
    if (t.type === "paragraph") {
      const segs = inl(t.tokens); const txt = plain(segs);
      const next = parts[p].slice(k + 1).find((x) => x.type !== "space");
      const leadsIn = /:\s*$/.test(txt) && next && (next.type === "list" || next.type === "table" || next.type === "paragraph");
      let m;
      if (segs.length === 1 && segs[0].bold && (m = txt.match(/^(\d+\.\d+)\s+(.*)$/))) {
        out.push(clause(m[1], [{ text: m[2], bold: true }], { keepNext: true, spacing: { before: 120, after: 80 } }));
      } else if ((m = txt.match(/^(\d+\.\d+)\s+([\s\S]*)$/))) {
        const rest = segs.slice(); rest[0] = { ...rest[0], text: rest[0].text.replace(/^\d+\.\d+\s+/, "") };
        out.push(clause(m[1], rest, leadsIn ? { keepNext: true } : {}));
      } else if ((m = txt.match(/^(\([Α-ΩA-Zα-ωa-z]\))\s+([\s\S]*)$/))) {
        const rest = segs.slice(); rest[0] = { ...rest[0], text: rest[0].text.replace(/^\([^)]+\)\s*/, "") };
        if (!rest[0].text) rest.shift();
        if (rest[0]) rest[0] = { ...rest[0], text: rest[0].text.replace(/^\s+/, "") };
        out.push(clause(m[1], rest));
      } else {
        out.push(P(runs(segs), leadsIn ? { keepNext: true } : {}));
      }
      continue;
    }
    if (t.type === "list") {
      t.items.forEach((it, i) => out.push(new Paragraph({ children: runs(inl(it.tokens)), numbering: { reference: "dash", level: 0 },
        alignment: AlignmentType.JUSTIFIED, spacing: { after: 60, line: 276 }, keepNext: i < t.items.length - 1 })));
      out.push(new Paragraph({ children: [], spacing: { after: 60 } }));
      continue;
    }
    if (t.type === "table") {
      const header = t.header.map((c) => inl(c.tokens)); const rows = t.rows.map((r) => r.map((c) => inl(c.tokens)));
      const h0 = plain(header[0]);
      if (/^(Για τον Πάροχο|For the Provider)$/.test(h0)) { out.push(new Paragraph({ children: [], spacing: { before: 240 }, keepNext: true }), signatureBlock(header, rows)); }
      else out.push(table(header, rows), new Paragraph({ children: [], spacing: { after: 120 } }));
      continue;
    }
    fail(`unsupported block ${t.type}: ${String(t.raw).slice(0, 80)}`);
  }
  return out;
}

// ---------- front matter ----------
function centered(text, o = {}, po = {}) { return new Paragraph({ children: [run(text, o)], alignment: AlignmentType.CENTER, spacing: { after: 120 }, ...po }); }
function cover(L) {
  const el = L === "el";
  lang = el ? "el-GR" : "en-GB";
  const head = el ? ["Αρ. Σύμβασης", "Έκδοση", "Ημερομηνία", "Διαβάθμιση"] : ["Agreement No.", "Version", "Date", "Classification"];
  const vals = [CONTRACT_NO, el ? VERSION : VERSION_EN, DATE, el ? "Εμπιστευτικό" : "Confidential"];
  return [
    centered(FINAL ? "" : el ? "ΣΧΕΔΙΟ" : "DRAFT", { bold: true, color: "C00000", size: 20 }, { alignment: AlignmentType.RIGHT }),
    centered(el ? "ΣΥΜΒΑΣΗ ΠΑΡΟΧΗΣ ΥΠΗΡΕΣΙΩΝ ΠΛΗΡΟΦΟΡΙΚΗΣ" : "IT SERVICES AGREEMENT", { bold: true, size: 36, color: NAVY }, { spacing: { before: 2400, after: 120 } }),
    centered(el ? "" : `English translation – the ${fb.prevail} text prevails (Article 12.7)`, { size: 20, italics: true, color: NAVY }, { spacing: { after: 480 } }),
    centered(el ? "Φιλοξενία · Αξιολόγηση ασφάλειας · Συμβουλευτικές υπηρεσίες πληροφορικής" : "Hosting · Security assessment · IT consulting", { size: 20, italics: true }, { spacing: { after: 960 } }),
    centered(el ? "μεταξύ" : "between", { size: 20 }),
    centered(el ? PROVIDER : PROVIDER_EN, { bold: true, size: 26 }, { spacing: { after: 60 } }),
    centered(el ? "(«Πάροχος»)" : "(the “Provider”)", { size: 20 }, { spacing: { after: 240 } }),
    centered(el ? "και" : "and", { size: 20 }),
    centered(el ? CLIENT : CLIENT_EN, { bold: true, size: 26 }, { spacing: { after: 60 } }),
    centered(el ? "(«Πελάτης»)" : "(the “Client”)", { size: 20 }, { spacing: { after: 1200 } }),
    new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W / 4, W / 4, W / 4, W / 4], borders: BORDERS,
      rows: [head, vals].map((r, i) => new TableRow({ children: r.map((c) => cell([new Paragraph({ children: [run(c, { size: 18, bold: i === 0, color: i === 0 ? NAVY : undefined })],
        alignment: AlignmentType.CENTER, spacing: { after: 0 } })], W / 4, i === 0 ? { shading: { fill: "DCE3F0", type: ShadingType.CLEAR, color: "auto" } } : {})) })) }),
  ];
}
function summary(L) {
  const el = L === "el";
  lang = el ? "el-GR" : "en-GB";
  const rows = el ? [
    ["Συμβαλλόμενοι", `${PROVIDER} (Πάροχος) – ${CLIENT} (Πελάτης)`, "Προοίμιο"],
    ["Αντικείμενο", "Φιλοξενία, αξιολόγηση ασφάλειας, συμβουλευτικές υπηρεσίες πληροφορικής", "1, 2"],
    ["Διάρκεια", `${fa.term} μήνες από την Ημερομηνία Έναρξης`, "6.1"],
    ["Αμοιβή", `${fa.fee[1]} € + ΦΠΑ ${fa.fee[2]}% ${fa.fee[3]} € = ${fa.fee[4]} €`, "5.1"],
    ["Πληρωμή", MODE === "lump"
      ? `Εφάπαξ ${fa.fee[4]} € (${fa.fee[1]} € + ΦΠΑ ${fa.fee[3]} €), τιμολόγιο την Ημερομηνία Έναρξης, εξόφληση εντός ${fa.days} ημερών`
      : `${fa.inst} μηνιαίες δόσεις × ${instTotal} € (${instNet} € + ΦΠΑ ${instVat} €), εξόφληση εντός ${fa.days} ημερών`, "5.3, 5.4"],
    ["Επίπεδο υπηρεσιών", `Διαθεσιμότητα ${fa.sla}% μηνιαίως`, "Παρ. 1"],
    ["Όριο ευθύνης", `${fa.cap} €`, "10.2"],
    ["Εμπιστευτικότητα", `${fa.conf} έτη μετά τη λήξη`, "7.4"],
    ["Δίκαιο – δικαστήρια", `Ελληνικό δίκαιο, δικαστήρια ${fa.courts}`, "12.1"],
    ["Υπερισχύον κείμενο", `Το ${fa.prevail} κείμενο`, "12.7"],
  ] : [
    ["Parties", `${PROVIDER_EN} (Provider) – ${CLIENT_EN} (Client)`, "Preamble"],
    ["Subject", "Hosting, security assessment, IT consulting", "1, 2"],
    ["Term", `${fb.term} months from the Start Date`, "6.1"],
    ["Fee", `€${fb.fee[1]} + ${fb.fee[2]}% VAT €${fb.fee[3]} = €${fb.fee[4]}`, "5.1"],
    ["Payment", MODE === "lump"
      ? `Single payment of €${fb.fee[4]} (€${fb.fee[1]} + €${fb.fee[3]} VAT), invoiced on the Start Date, payable within ${fb.days} days of receipt of the invoice`
      : `${fb.inst} monthly instalments, payable within ${fb.days} days of receipt of the invoice`, "5.3, 5.4"],
    ["Service level", `Availability ${fb.sla}% per month`, "Annex 1"],
    ["Liability cap", `€${fb.cap}`, "10.2"],
    ["Confidentiality", `${fb.conf} years after termination`, "7.4"],
    ["Law – courts", `Greek law, courts of ${fb.courts}`, "12.1"],
    ["Prevailing text", `The ${fb.prevail} text`, "12.7"],
  ];
  const cw = [2300, W - 3300, 1000];
  const headCell = (t, w) => cell([new Paragraph({ children: [run(t, { bold: true, size: 18, color: NAVY })], spacing: { after: 0 } })], w,
    { shading: { fill: "DCE3F0", type: ShadingType.CLEAR, color: "auto" } });
  const body = rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell([new Paragraph({ children: [run(c, { size: 18, bold: i === 0 })],
    spacing: { after: 0 }, alignment: i === 2 ? AlignmentType.CENTER : AlignmentType.LEFT })], cw[i])) }));
  return [
    new Paragraph({ children: [run(el ? "ΣΥΝΟΠΤΙΚΑ ΣΤΟΙΧΕΙΑ ΣΥΜΒΑΣΗΣ" : "KEY TERMS", { bold: true, size: 24, color: NAVY })], spacing: { after: 160 }, pageBreakBefore: true }),
    new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, borders: BORDERS,
      rows: [new TableRow({ tableHeader: true, children: (el ? ["Στοιχείο", "Περιγραφή", "Άρθρο"] : ["Item", "Description", "Article"]).map((h, i) => headCell(h, cw[i])) }), ...body] }),
    new Paragraph({ children: [run(el ? "Ο πίνακας είναι ενημερωτικός και δεν αποτελεί μέρος της Σύμβασης· σε κάθε απόκλιση υπερισχύουν οι όροι της Σύμβασης."
      : "This table is for information only and does not form part of the Agreement; the terms of the Agreement prevail.", { size: 17, italics: true })], spacing: { before: 120, after: 360 } }),
  ];
}
function contents(L) {
  const el = L === "el";
  lang = el ? "el-GR" : "en-GB";
  const hs = parts[el ? "A" : "B"].filter((t) => t.type === "heading").map(htext);
  const mk = (t) => new TableRow({ cantSplit: true, children: [cell([new Paragraph({ children: [run(t, { size: 18 })], spacing: { after: 0 } })], W)] });
  return [
    new Paragraph({ children: [run(el ? "ΠΕΡΙΕΧΟΜΕΝΑ" : "CONTENTS", { bold: true, size: 24, color: NAVY })], spacing: { after: 160 }, pageBreakBefore: true }),
    new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W], borders: BORDERS, rows: hs.map(mk) }),
  ];
}
function partTitle(p) {
  lang = LANG[p];
  if (p === "A") return [
    new Paragraph({ children: [run("ΣΥΜΒΑΣΗ ΠΑΡΟΧΗΣ ΥΠΗΡΕΣΙΩΝ ΠΛΗΡΟΦΟΡΙΚΗΣ", { bold: true, size: 28, color: NAVY })], alignment: AlignmentType.CENTER, spacing: { after: 60 }, pageBreakBefore: true }),
    centered(`Αρ. Σύμβασης: ${CONTRACT_NO}`, { size: 20 }, { spacing: { after: 360 } }),
  ];
  return [
    new Paragraph({ children: [run("IT SERVICES AGREEMENT", { bold: true, size: 28, color: NAVY })], alignment: AlignmentType.CENTER, spacing: { after: 60 }, pageBreakBefore: true }),
    centered(`Agreement No.: ${CONTRACT_NO}`, { size: 20 }, { spacing: { after: 60 } }),
    centered("English translation. In case of discrepancy, the text designated in Article 12.7 prevails.", { size: 18, italics: true }, { spacing: { after: 360 } }),
  ];
}

// ---------- header / footer ----------
function hdr(left, right, lg = "el-GR") {
  const was = lang; lang = lg;
  const h = new Header({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: W }], children: [run(left, { size: 16, color: "595959" }),
    new TextRun({ children: [new Tab(), right], font: FONT, size: 16, bold: true, color: NAVY, language: { value: lg } })],
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: NAVY, space: 4 } } })] });
  lang = was; return h;
}
function ftr(initials, pageWord, ofWord, lg = "el-GR") {
  const was = lang; lang = lg;
  const f = new Footer({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: W }], children: [run(initials, { size: 16, color: "595959" }),
    new TextRun({ children: [new Tab(),
      `${pageWord} `, PageNumber.CURRENT, ` ${ofWord} `, PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: "595959", language: { value: lg } })],
  border: { top: { style: BorderStyle.SINGLE, size: 4, color: "8EA0BF", space: 4 } } })] });
  lang = was; return f;
}
const PAGE = { size: { width: 11906, height: 16838 }, margin: { top: 1417, right: 1417, bottom: 1417, left: 1417, header: 709, footer: 709 } };
const numbering = { config: [{ reference: "dash", levels: [{ level: 0, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT,
  style: { paragraph: { indent: { left: HANG + 400, hanging: 300 } }, run: { font: FONT } } }] }] };
const styles = { default: { document: { run: { font: FONT, size: 21 }, paragraph: { spacing: { after: 120 } } } } };

// ---------- contract ----------
const bodyA = renderPart("A");
const bodyB = renderPart("B");
const blankFirst = () => ({ header: new Header({ children: [new Paragraph({ children: [] })] }), footer: new Footer({ children: [new Paragraph({ children: [] })] }) });
const contractEl = new Document({
  creator: PROVIDER, title: "Σύμβαση Παροχής Υπηρεσιών Πληροφορικής", lastModifiedBy: PROVIDER, styles, numbering,
  sections: [{ properties: { page: PAGE, titlePage: true },
    headers: { default: hdr(`Σύμβαση Παροχής Υπηρεσιών Πληροφορικής αρ. ${CONTRACT_NO}`, "ΕΜΠΙΣΤΕΥΤΙΚΟ"), first: blankFirst().header },
    footers: { default: ftr("Μονογραφές:   Πάροχος ________   Πελάτης ________", "Σελίδα", "από"), first: blankFirst().footer },
    children: [...cover("el"), ...summary("el"), ...contents("el"), ...partTitle("A"), ...bodyA] }],
});
const contractEn = new Document({
  creator: PROVIDER_EN, title: "IT Services Agreement (English translation)", lastModifiedBy: PROVIDER_EN, styles, numbering,
  sections: [{ properties: { page: PAGE, titlePage: true },
    headers: { default: hdr(`IT Services Agreement No. ${CONTRACT_NO}`, "CONFIDENTIAL", "en-GB"), first: blankFirst().header },
    footers: { default: ftr("Initials:   Provider ________   Client ________", "Page", "of", "en-GB"), first: blankFirst().footer },
    children: [...cover("en"), ...summary("en"), ...contents("en"), ...partTitle("B"), ...bodyB] }],
});

// ---------- internal approval sheet ----------
// share of the net fee, one decimal, Greek comma: 20000/50000 → "40", 1/3 → "33,3"
function pctEl(c, total) { const t = Math.round((c * 1000) / total); return t % 10 ? `${Math.floor(t / 10)},${t % 10}` : String(t / 10); }
function approval() {
  lang = "el-GR";
  const months = TERM;
  if (months !== 12) fail(`term is ${months} months; the accrual line is written for 12`);
  // cents: the same amount every month, the rounding difference in the last month
  const monthC = Math.round(FEE[0] / months);
  const lastC = FEE[0] - monthC * (months - 1);
  const deferredC = IA.R[0].net * nInst - monthC * nInst;   // billed minus recognised at the end of the last invoiced month
  if (!(nInst < months) || !(deferredC > 0)) fail("the accrual line is written for fewer instalments than months; rewrite it for this schedule");
  if (deferredC !== monthC * (months - nInst - 1) + lastC) fail("accrual does not add up");
  const gr = (c) => (c / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const seg = (t, b = false) => [{ text: t, bold: b }];
  const T = (head, rows, w) => table(head.map((h) => seg(h)), rows.map((r) => r.map((c) => seg(c))), { widths: w, keepAll: true });
  const H = (t) => new Paragraph({ children: [run(t, { bold: true, size: 22, color: NAVY })], spacing: { before: 240, after: 100 }, keepNext: true });
  const note = (t) => P([run(t, { size: 18 })], { keepLines: true, spacing: { before: 80, after: 120, line: 260 } });
  return new Document({ creator: PROVIDER, title: "Φύλλο έγκρισης σύμβασης", styles, numbering,
    sections: [{ properties: { page: PAGE },
      headers: { default: hdr(`Φύλλο έγκρισης – Σύμβαση αρ. ${CONTRACT_NO}`, "ΕΣΩΤΕΡΙΚΟ – ΔΕΝ ΑΠΟΣΤΕΛΛΕΤΑΙ") },
      footers: { default: ftr(`${PROVIDER} · ${DATE}`, "Σελίδα", "από") },
      children: [
        new Paragraph({ children: [run("ΦΥΛΛΟ ΕΓΚΡΙΣΗΣ ΣΥΜΒΑΣΗΣ", { bold: true, size: 32, color: NAVY })], alignment: AlignmentType.CENTER, spacing: { after: 60 } }),
        centered("Εσωτερικό έγγραφο. Δεν αποστέλλεται στον αντισυμβαλλόμενο.", { size: 18, italics: true, color: "C00000" }, { spacing: { after: 240 } }),
        H("Α. Στοιχεία σύμβασης"),
        T(["Στοιχείο", "Τιμή"], [
          ["Αριθμός σύμβασης", CONTRACT_NO],
          ["Εταιρεία", PROVIDER],
          ["Αντισυμβαλλόμενος", CLIENT],
          ["Σχέση με τον αντισυμβαλλόμενο", "Συνδεδεμένο μέρος (ίδιοι εταίροι / όμιλος) – ΝΑΙ"],
          ["Αντικείμενο", "Φιλοξενία, αξιολόγηση ασφάλειας, συμβουλευτικές υπηρεσίες (Άρθρα 1–2)"],
          ["Έγγραφα", "Ελληνικό (υπερισχύει) και αγγλικό, χωριστά έγγραφα (Άρθρο 12.7)"],
          ["Διάρκεια", `${fa.term} μήνες από την Ημερομηνία Έναρξης ${START || BLANK} (Άρθρο 6.1)`],
          ["Αξία", `${fa.fee[1]} € + ΦΠΑ ${fa.fee[3]} € = ${fa.fee[4]} € (Άρθρο 5.1)`],
          ["Τρόπος πληρωμής", MODE === "lump" ? "Εφάπαξ (ένα τιμολόγιο)" : `${nInst} ισόποσες μηνιαίες δόσεις`],
          ["Πληρωμή", MODE === "lump"
            ? `Εφάπαξ ${instTotal} €, τιμολόγιο την Ημερομηνία Έναρξης, εξόφληση εντός ${fa.days} ημερών (Άρθρα 5.3–5.4)`
            : `${nInst} μηνιαίες δόσεις × ${instTotal} €, μήνες 1–${nInst}, εξόφληση εντός ${fa.days} ημερών (Άρθρα 5.3–5.4)`],
          ["Όριο ευθύνης", `${fa.cap} € (Άρθρο 10.2)`],
          ["Κέντρο εσόδου / έργο", META.revenue_center || BLANK],
          ["Υπεύθυνος σύμβασης", META.contract_owner || BLANK],
        ], [3200, W - 3200]),
        H("Β. Κατανομή αμοιβής (Άρθρο 5.2)"),
        T(["Υπηρεσία", "Καθαρή αξία (€)", "%", "Τεκμηρίωση τιμής"], [
          ...[["Φιλοξενία (hosting)", "basis_hosting"], ["Αξιολόγηση ασφάλειας", "basis_security"], ["Συμβουλευτικές υπηρεσίες", "basis_consulting"]].map(([name, key], i) => [
            name, SPLIT ? fa.split[i] : BLANK, SPLIT ? pctEl(SPLIT[i], FEE[0]) : BLANK, META[key] || BLANK]),
          ["Σύνολο", fa.fee[1], "100", ""],
        ], [2700, 1800, 900, W - 5400]),
        H("Γ. Πρόγραμμα τιμολόγησης και αναγνώριση εσόδου"),
        T([MODE === "lump" ? "Πληρωμή" : "Δόση", "Ημ/νία έκδοσης", "Καθαρή (€)", "ΦΠΑ (€)", "Σύνολο (€)", "Αρ. τιμολογίου", "Εξοφλήθηκε"],
          instRows.map((r) => [r.label, r.date, ...r.raw, "", "☐"]),
          MODE === "lump" ? [1100, 1500, 1250, 1100, 1250, 1572, 1300] : [800, 1500, 1250, 1100, 1250, 1872, 1300]),
        note(`Αναγνώριση εσόδου: ${gr(FEE[0])} € σε ${months} μήνες, ${gr(monthC)} € τον μήνα στους μήνες 1–${months - 1} και ${gr(lastC)} € τον μήνα ${months} (διαφορά στρογγυλοποίησης). ${nInst === 1 ? `Τον μήνα 1 τιμολογείται εφάπαξ ${instNet} €` : `Στους μήνες 1–${nInst} τιμολογούνται ${instNet} € τον μήνα`}, άρα στο τέλος του μήνα ${nInst} έχουν τιμολογηθεί ${gr(deferredC)} € περισσότερα από όσα αναγνωρίστηκαν· το ποσό είναι έσοδο επόμενων μηνών και αναγνωρίζεται ${nInst + 1 === months ? `τον μήνα ${months}` : `στους μήνες ${nInst + 1}–${months}`}. Για τον Πελάτη ισχύει το αντίστροφο (προπληρωμένο έξοδο). Αν η σύμβαση εκτείνεται σε δύο χρήσεις, το λογιστήριο κατανέμει ανά χρήση.`),
        H("Δ. Έλεγχοι πριν από την υπογραφή"),
        T(["#", "Έλεγχος", "Ναι / Όχι", "Παρατηρήσεις"], [
          "Τεκμηρίωση ότι η τιμή είναι τιμή ίσων αποστάσεων (τιμοκατάλογος, συγκρίσιμες προσφορές, ώρες × τιμή) – άρθρο 50 ν. 4172/2013",
          "Το λογιστήριο έλεγξε αν απαιτείται φάκελος τεκμηρίωσης και συνοπτικός πίνακας ενδοομιλικών συναλλαγών (Κώδικας Φορολογικής Διαδικασίας, ισχύον άρθρο)",
          "Υπογράφοντες: δεν υπάρχει αυτοσύμβαση (άρθρο 235 ΑΚ) ή υπάρχει ρητή άδεια στα καταστατικά",
          "Πιστοποιητικό εκπροσώπησης ΓΕΜΗ για κάθε υπογράφοντα",
          "Εγκρίσεις εταιρικών οργάνων κάθε μέρους κατά τη νομική του μορφή (π.χ. συναλλαγή με συνδεδεμένο μέρος)",
          "Ηλεκτρονική τιμολόγηση / myDATA και στοιχεία τιμολόγησης Πελάτη (Άρθρο 5.8)",
          `Η υποδομή καλύπτει διαθεσιμότητα ${fa.sla}% και κρίσιμη υποστήριξη 24/7 (Παράρτημα 1)`,
          "Παράρτημα 3: κατάλογος υπεργολάβων επεξεργασίας συμπληρωμένος",
          "Παράρτημα 2: εύρος ελέγχων ασφάλειας συμπληρωμένο πριν από τον πρώτο έλεγχο",
          ...(MODE === "lump" ? ["Όροι προκαταβολής της ετήσιας αμοιβής από συνδεδεμένο μέρος τεκμηριωμένοι ως όροι ίσων αποστάσεων (π.χ. έκπτωση ή αιτιολόγηση)"] : []),
          "Όλα τα πεδία [●] της σύμβασης έχουν συμπληρωθεί",
        ].map((t, i) => [String(i + 1), t, "☐ / ☐", ""]), [500, 5272, 1200, 2100]),
        H("Ε. Εγκρίσεις"),
        T(["Ρόλος", "Ονοματεπώνυμο", "Απόφαση", "Υπογραφή", "Ημερομηνία"], [
          ["Υπεύθυνος σύμβασης (σύνταξη)", "", "☐ Εγκρίνεται\n☐ Με παρατηρήσεις\n☐ Απορρίπτεται", "", ""],
          ["Νομικός σύμβουλος", "", "☐ Εγκρίνεται\n☐ Με παρατηρήσεις\n☐ Απορρίπτεται", "", ""],
          ["Λογιστήριο / Οικονομική διεύθυνση", "", "☐ Εγκρίνεται\n☐ Με παρατηρήσεις\n☐ Απορρίπτεται", "", ""],
          ["Διοίκηση – Νόμιμος εκπρόσωπος", "", "☐ Εγκρίνεται\n☐ Με παρατηρήσεις\n☐ Απορρίπτεται", "", ""],
        ], [1900, 2000, 2272, 1500, 1400]),
        H("ΣΤ. Παρατηρήσεις"),
        ...[1, 2, 3].map(() => new Paragraph({ children: [new TextRun({ children: [new Tab()], color: "8EA0BF" })], tabStops: [{ type: TabStopType.RIGHT, position: W, leader: "underscore" }], spacing: { before: 200, after: 0 } })),
      ] }] });
}

(async () => {
  // A Word file is a zip. The packer also writes an entry for each folder (word/, _rels/ …); the kit's files hold
  // files only, in the packer's order. (Each file is copied into a new zip: removing a folder entry from the packed
  // one would take the files under it too.)
  const filesOnly = async (buf) => {
    const JSZip = require("jszip");
    const z = await JSZip.loadAsync(buf);
    if (!Object.values(z.files).some((f) => f.dir)) return buf;
    const out = new JSZip();
    for (const [n, f] of Object.entries(z.files)) if (!f.dir) out.file(n, await f.async("nodebuffer"), { createFolders: false, date: f.date });
    return out.generateAsync({ type: "nodebuffer", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  };
  const elBuf = await filesOnly(await Packer.toBuffer(contractEl));
  const enBuf = await filesOnly(await Packer.toBuffer(contractEn));
  const aBuf = await filesOnly(await Packer.toBuffer(approval()));
  if (FINAL) {
    const JSZip = require("jszip");
    for (const [name, buf] of [["Greek", elBuf], ["English", enBuf]]) {
      const z = await JSZip.loadAsync(buf);
      for (const n of Object.keys(z.files).filter((n) => n.endsWith(".xml"))) {
        const txt = (await z.file(n).async("string")).replace(/<[^>]+>/g, "");
        if (/\[[^\]]*\]|●/.test(txt)) fail(`--final: placeholder left in the ${name} file, ${n}`);
      }
    }
  }
  // the combined one-file version of before 2026-12-20 must be moved away first, so no old copy is sent by mistake
  for (const legacy of ["services-agreement-for-signing.docx", "services-agreement-for-signing.pdf"])
    if (fs.existsSync(path.join(OUTDIR, legacy))) fail(`${path.join(OUTDIR, legacy)} is the old combined Greek/English file; move it away, then build again`);
  // an interrupted earlier build leaves .new/.old files: stop, so a person decides which set is right
  for (const base of ["services-agreement-el.docx", "services-agreement-en.docx", "approval-sheet-internal.docx"])
    for (const ext of [".new", ".old"]) {
      const p = path.join(OUTDIR, base + ext);
      let there = false;
      try { fs.lstatSync(p); there = true; } catch (_) { /* not there */ }
      if (there) fail(`${p} is left over from an interrupted build; check it and remove it, then build again`);
    }
  // never overwrite the other version: an existing client copy in OUTDIR must be of the same payment mode
  for (const [name, L, I] of [["services-agreement-el.docx", LUMP_A, /5\.3\s+Η αμοιβή καταβάλλεται σε .{1,40}? ισόποσες μηνιαίες δόσεις/],
                               ["services-agreement-en.docx", LUMP_B, /5\.3\s+The fee is payable in .{1,40}? equal monthly instalments/]]) {
    const old = path.join(OUTDIR, name);
    if (!fs.existsSync(old)) continue;
    let txt = "";
    try {
      const JSZip = require("jszip");
      const xml = await (await JSZip.loadAsync(fs.readFileSync(old))).file("word/document.xml").async("string");
      if (!/<w:body>/.test(xml) || !/<\/w:body>\s*<\/w:document>\s*$/.test(xml)) throw new Error("word/document.xml is incomplete");
      txt = xml.replace(/<w:tab\/>/g, " ").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "");
    } catch (e) { fail(`${old} cannot be read (${e.message}); move it away first`); }
    const lump = L.test(txt.replace(/(5\.3)\s+/g, "\n$1 ")), inst = I.test(txt);
    const was = lump && !inst ? "lump" : inst && !lump ? "instalments" : null;
    if (was !== MODE) fail(`${old} is ${was ? `the ${was} version` : "of unknown payment mode"}; refusing to overwrite it with the ${MODE} version (move it away first)`);
  }
  fs.mkdirSync(OUTDIR, { recursive: true });
  const ce = path.join(OUTDIR, "services-agreement-el.docx");
  const cn = path.join(OUTDIR, "services-agreement-en.docx");
  const a = path.join(OUTDIR, "approval-sheet-internal.docx");
  // write all to temporary files, then swap them in; restore the old set if any step fails
  const pairs = [[ce, elBuf], [cn, enBuf], [a, aBuf]];
  const done = [], staged = [];
  try {
    for (const [f, buf] of pairs) { fs.writeFileSync(f + ".new", buf, { flag: "wx" }); staged.push(f); }
    for (const [f] of pairs) {
      const had = fs.existsSync(f);
      if (had) fs.renameSync(f, f + ".old");
      done.push([f, had]);
      fs.renameSync(f + ".new", f);
    }
  } catch (e) {
    const lost = [];
    for (const [f, had] of done.reverse()) {
      try {
        if (had) fs.renameSync(f + ".old", f);
        else fs.unlinkSync(f);
      } catch (r) { lost.push(`${f}: ${r.message}`); }
    }
    for (const f of staged) { try { fs.unlinkSync(f + ".new"); } catch (_) { /* already moved or gone */ } }
    if (lost.length) fail(`could not write the output files (${e.message}), and could not restore: ${lost.join("; ")}; the .old files hold the previous files`);
    fail(`could not write the output files, the previous files are kept: ${e.message}`);
  }
  for (const [f] of pairs) if (fs.existsSync(f + ".old")) fs.unlinkSync(f + ".old");
  for (const [f] of pairs) console.log("built", f);
  console.log("facts", JSON.stringify({ mode: MODE, provider: PROVIDER, client: CLIENT, fee: fa.fee.slice(1), inst: [nInst, instTotal], sla: fa.sla, cap: fa.cap, term: TERM, no: CONTRACT_NO }));
})().catch((e) => fail(e.stack));
