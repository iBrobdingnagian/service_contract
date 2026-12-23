#!/usr/bin/env python3
"""Independent check of the built Word files against the Markdown export.

Usage: python3 -I verify.py <export.md> <contract_el.docx> <contract_en.docx> <approval.docx>
Uses plain regexes, not the builder's Markdown parser. Exit 1 on any problem.
Checks:
  - the export has exactly the sections Notes -> Part A -> Part B, with Articles 1-12 and Annexes 1-4 in each part;
  - Annex 4 (fee breakdown) adds up to 5.1 and, per category, to 5.2, and its table is the same in the Word files;
  - every paragraph, list item, heading and table cell of Part A is in the Greek file and of Part B in the English
    file, in source order; the English file has Greek letters only inside Part B text, the Greek file no Part B text;
  - no line of the internal notes, no web address, no Markdown or HTML mark is in any part of the contract
    or the approval sheet (body, headers, footers, metadata);
  - the approval sheet has its sections, one row per instalment with the source amounts, and the accrual line.
"""
import html
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET

argv = [a for a in sys.argv[1:] if not a.startswith("--leak-words=")]
leak_files = [a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--leak-words=")]
if len(argv) != 4 or len(leak_files) > 1:
    sys.exit("usage: verify.py <export.md> <contract_el.docx> <contract_en.docx> <approval.docx> [--leak-words=<file>]")
src, contract_el, contract_en, approval = argv


# ---------- private words: read first, so that no message of this program can print one ----------
# User names, internal names: one per line in a file kept outside the kit. A hit is reported by its line in that file,
# never printed. Ignored: entries under 4 characters (they would match ordinary words), comments (#) and the lines
# meant only for the kit's privacy test (kit:). Words are compared folded, as fill.js does: no accents, lower case,
# final sigma as sigma, so equivalent spellings compare equal.
def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c)[0] != "M").lower().replace("ς", "σ")


PRIVATE = []
if leak_files:
    try:
        with open(leak_files[0], encoding="utf-8") as fh:
            PRIVATE = [(i, fold(w.strip())) for i, w in enumerate(fh.read().splitlines(), 1)]
    except (OSError, UnicodeDecodeError) as e:
        sys.exit(f"--leak-words: the file cannot be read ({type(e).__name__})")
    PRIVATE = [(i, w) for i, w in PRIVATE if len(w) >= 4 and not w.startswith("#") and not w.startswith("kit:")]


def printable(s):
    # a message that quotes contract text never prints a word of the private list
    return "(text withheld: it holds a word of the private list)" if any(w in fold(s) for _, w in PRIVATE) else s


def stop(msg):
    # every refusal before the report goes through here
    sys.exit(printable(msg))


def unexpected(kind, err, tb):
    # an error this program did not foresee: its text could quote the contract or a file name, so only its kind and
    # the line of this program are printed
    while tb.tb_next:
        tb = tb.tb_next
    sys.stderr.write(f"Traceback withheld: {kind.__name__} at verify.py line {tb.tb_lineno}\n")


sys.excepthook = unexpected

try:
    with open(src, encoding="utf-8") as fh:
        md = fh.read()
except (OSError, UnicodeDecodeError) as e:
    stop(f"the export cannot be read ({type(e).__name__})")
problems = []

# ---------- structure of the export ----------
h2 = re.findall(r"^## (.+?)\s*$", md, re.M)
if h2 != ["Notes before signing", "Μέρος Α – Ελληνικό κείμενο", "Part B – English text"]:
    stop("unexpected sections in the export: " + printable(str(h2)))  # the headings alone are withheld, the reason stays
if len(re.findall(r"^# ", md, re.M)) != 1:
    stop("the export must have exactly one H1 title")
notes_md = re.search(r"^## Notes before signing\s*$(.*?)^## ", md, re.M | re.S).group(1)
part_a = re.search(r"^## Μέρος Α – Ελληνικό κείμενο\s*$(.*?)^## ", md, re.M | re.S).group(1)
part_b = re.search(r"^## Part B – English text\s*$(.*)", md, re.M | re.S).group(1)
for name, body, art, anx in (("A", part_a, "Άρθρο", "Παράρτημα"), ("B", part_b, "Article", "Annex")):
    arts = [int(n) for n in re.findall(rf"^### (?:\*\*)?{art} (\d+) – ", body, re.M)]
    anxs = [int(n) for n in re.findall(rf"^### (?:\*\*)?{anx} (\d) – ", body, re.M)]
    if arts != list(range(1, 13)) or anxs != [1, 2, 3, 4]:
        stop(f"Part {name}: articles {arts}, annexes {anxs}")


def clean(s):
    s = re.sub(r"\\(.)", r"\1", s)
    s = s.replace("**", "")
    s = html.unescape(s)
    s = re.sub(r"<([^@>\s]+@[^>\s]+)>", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def units_of(body):
    out = []
    for line in body.splitlines():
        line = line.strip()
        if not line or re.fullmatch(r"\|?[\s:|-]+\|?", line) or line == "---":
            continue
        if line.startswith("|"):
            out += [clean(c) for c in line.strip("|").split("|") if clean(c)]
            continue
        if line.startswith("### "):
            # headings are set on two lines: "Άρθρο 1" and its title
            out += [clean(x) for x in clean(line[4:]).split(" – ", 1)]
            continue
        out.append(clean(re.sub(r"^[-*]\s+", "", line)))
    return out


units_a, units_b = units_of(part_a), units_of(part_b)
units = units_a + units_b
if len(units) < 350:
    stop(f"only {len(units)} source units: the export looks incomplete")


W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
FORBIDDEN = {W + t for t in ("ins", "del", "delText", "moveFrom", "moveTo", "vanish", "specVanish", "webHidden",
                             "hyperlink", "fldSimple", "sdt", "customXml", "altChunk", "subDoc")}
TREES = {}


def docx_parts(path):
    # a file that is missing or is not a Word file is a refusal in this program's own words (no path, no file text)
    try:
        z = zipfile.ZipFile(path)
        names = z.namelist()
    except Exception as e:
        stop(f"a Word file cannot be opened ({type(e).__name__})")
    out = {}
    for n in names:
        if not n.endswith((".xml", ".rels")):
            continue
        try:
            x = z.read(n).decode("utf-8")
        except Exception as e:
            stop(f"a part of a Word file cannot be read ({type(e).__name__})")
        try:
            root = ET.fromstring(x.encode("utf-8"))
        except ET.ParseError as e:
            stop(f"{path}:{n}: malformed XML ({e})")
        TREES[(path, n)] = root
        if n.endswith(".rels"):
            for rel in root.iter():
                if rel.get("TargetMode") == "External" or re.match(r"\s*(https?:|www\.)", rel.get("Target", "")):
                    out["LINK:" + n] = "https://external-relationship"
            continue
        # by namespace, not by prefix: tracked changes, hidden text and links are never in a built file
        bad = sorted({el.tag.replace(W, "w:") for el in root.iter() if el.tag in FORBIDDEN})
        if bad:
            problems.append(f"{path}:{n}: not allowed in a built file: {', '.join(bad)}")
        # the only fields a built file has are the page numbers in the footer
        for el in root.iter(W + "instrText"):
            if not re.fullmatch(r"\s*(PAGE|NUMPAGES)(\s+\\\* MERGEFORMAT)?\s*", el.text or ""):
                problems.append(f"{path}:{n}: field {el.text!r} not allowed in a built file")
        if re.search(r"HYPERLINK", x):
            out["LINK:" + n] = "https://hyperlink-element"
        x = re.sub(r"<w:tab/>", " ", x)
        x = re.sub(r"</w:p>", "\n", x)
        out[n] = html.unescape(re.sub(r"<[^>]+>", "", x))
    return out


def flat(s):
    return re.sub(r"\s+", " ", s)


ce = docx_parts(contract_el)
cn = docx_parts(contract_en)
at = docx_parts(approval)
paras_el = [flat(x).strip() for x in ce["word/document.xml"].split("\n")]
paras_en = [flat(x).strip() for x in cn["word/document.xml"].split("\n")]

# ---------- every source unit is a whole paragraph of its language file, in source order ----------
missing = []
for name, us, paras in (("Greek", units_a, paras_el), ("English", units_b, paras_en)):
    try:
        cur = paras.index(us[0])
    except ValueError:
        cur = 0
        problems.append(f"{name} file: first unit not found as a paragraph: {us[0][:80]}")
    for u in us:
        try:
            cur = paras.index(u, cur) + 1
        except ValueError:
            missing.append(f"[{name}] {u}")

# ---------- each file holds one language ----------
GREEK = re.compile(r"[\u0370-\u03ff\u1f00-\u1fff]")
set_b = set(units_b)
# the Client's registered name (Part B, party (b)) may be in Greek letters; it may appear on the English cover and key terms
cl_b = re.search(r"^\(b\) the company (.+?), with its registered office", "\n".join(units_b), re.M)
names_b = [cl_b.group(1)] if cl_b and not re.fullmatch(r"\[[^\]]*\]", cl_b.group(1)) else []
def strip_names(x):
    for nm in names_b:
        x = x.replace(nm, "")
    return x
for n, t in cn.items():
    if n == "word/document.xml":
        bad = [x for x in (flat(l).strip() for l in t.split("\n")) if GREEK.search(strip_names(x)) and x not in set_b]
    else:
        bad = [x for x in (flat(l).strip() for l in t.split("\n")) if GREEK.search(strip_names(x))]
    for x in bad[:5]:
        problems.append(f"English file {n}: Greek text outside Part B: {x[:80]!r}")
body_el = flat(ce["word/document.xml"])
only_b = [u for u in units_b if len(u) >= 30 and u not in units_a and not any(u in a for a in units_a)]
for u in only_b:
    if u in body_el:
        problems.append(f"Greek file holds English text: {u[:80]!r}")

# ---------- leaks ----------
LEAKS = ["Notes before signing", "Σημειώσεις πριν", "claude", "artifact", "anthropic",
         "http:", "https:", "www.", "\\", "**", "&#", " | ", "<a ", "pending"]
WORD_LEAKS = [r"\btemplate\b", r"\bπρότυπο\b"]
# (the private word list, PRIVATE, was read at the start)
notes = []
for line in notes_md.splitlines():
    line = re.sub(r"^\s*([-*]\s+|\|)", "", line)
    for piece in (line.split("|") if "|" in line else [line]):
        c = clean(piece)
        if len(c) >= 20 and c not in units and not any(c in u for u in units):
            key = c[:60]
            notes.append(c if any(key in u for u in units) else key)
leaks = []
for doc, texts in (("contract-el", ce), ("contract-en", cn), ("approval", at)):
    for part, t in texts.items():
        low, ft, folded = t.lower(), flat(t), fold(t)
        leaks += [f"{doc}:{part}: {k!r}" for k in LEAKS if k.lower() in low]
        leaks += [f"{doc}:{part}: {k!r}" for k in WORD_LEAKS if re.search(k, t, re.I)]
        leaks += [f"{doc}:{part}: a word of the private list (line {i})" for i, w in PRIVATE if w in folded]
        leaks += [f"{doc}:{part}: notes line {x!r}" for x in notes if x in ft]

# ---------- approval sheet ----------
ab = flat(at["word/document.xml"])
for head in ["ΦΥΛΛΟ ΕΓΚΡΙΣΗΣ ΣΥΜΒΑΣΗΣ", "Α. Στοιχεία σύμβασης", "Β. Κατανομή αμοιβής", "Γ. Πρόγραμμα τιμολόγησης",
             "Δ. Έλεγχοι πριν από την υπογραφή", "Ε. Εγκρίσεις", "ΣΤ. Παρατηρήσεις", "Αναγνώριση εσόδου"]:
    if head not in ab:
        problems.append(f"approval sheet: section {head!r} missing")
# payment mode, from clause 5.3 in both languages
ca = "\n".join(clean(l) for l in part_a.splitlines())
cb = "\n".join(clean(l) for l in part_b.splitlines())
lump_a = bool(re.search(r"(?m)^5\.3 Η αμοιβή καταβάλλεται εφάπαξ\. Ο Πάροχος εκδίδει ένα τιμολόγιο για το συνολικό ποσό του Άρθρου 5\.1 κατά την Ημερομηνία Έναρξης\.", ca))
inst_a = bool(re.search(r"(?m)^5\.3 Η αμοιβή καταβάλλεται σε [^\n]*? ισόποσες μηνιαίες δόσεις", ca))
lump_b = bool(re.search(r"(?m)^5\.3 The fee is payable in a single payment\. The Provider issues one invoice for the full amount under Article 5\.1 on the Start Date\.", cb))
inst_b = bool(re.search(r"(?m)^5\.3 The fee is payable in [^\n]*? equal monthly instalments", cb))
if lump_a == inst_a or lump_b == inst_b or lump_a != lump_b:
    stop(f"payment mode unclear: Greek lump={lump_a} instalments={inst_a}, English lump={lump_b} instalments={inst_b}")
for name, txt in (("A", ca), ("B", cb)):
    if len(re.findall(r"(?m)^5\.3 ", txt)) != 1:
        stop(f"Part {name}: clause 5.3 must appear exactly once")
for name, paras in (("Greek", paras_el), ("English", paras_en)):
    n53 = sum(1 for p in paras if p.startswith("5.3 "))
    if n53 != 1:
        problems.append(f"{name} file: {n53} paragraphs start with 5.3, expected one")
LUMP = lump_a
fee_m = re.search(r"ορίζεται σε ([\d.,]+) €, πλέον ΦΠΑ (\d+)% ποσού ([\d.,]+) €, δηλαδή συνολικά ([\d.,]+) €", ca)
days_m = re.search(r"5\.4 (?:Κάθε δόση|Το τιμολόγιο) εξοφλείται εντός (\S+) ημερών", ca)
fee_b = re.search(r"is €(\S+), plus (\d+)% VAT of €(\S+), i\.e\. €(\S+) in total", cb)
days_b = re.search(r"5\.4 (?:Each instalment|The invoice) is payable within (\S+) days", cb)
if not fee_m or not days_m or not fee_b or not days_b:
    stop("clause 5.1 or 5.4 not found in Part A or B")
days = days_m.group(1)
if LUMP:
    # its own folding (casefold), under its own name: fold() above is the one the private words are compared with
    def fold_wording(t):
        t = unicodedata.normalize("NFD", t)
        return "".join(c for c in t if not unicodedata.combining(c)).casefold()
    words = re.compile(r"(?<![^\W_])δοσ(?:η|ησ|εισ|εων)(?![^\W_])|\binstal+ments?\b")
    for doc, texts in (("contract-el", ce), ("contract-en", cn), ("approval", at)):
        for part, t in texts.items():
            hit = words.search(fold_wording(t))
            if hit:
                problems.append(f"{doc}:{part}: instalment wording in the single-payment version: {hit.group(0)!r}")
else:
    n_words = re.search(r"5\.3 Η αμοιβή καταβάλλεται σε ([^\n]*?) ισόποσες", ca).group(1)
    n_words_b = re.search(r"5\.3 The fee is payable in ([^\n]*?) equal monthly", cb).group(1)

rows = []
in_schedule = False
for line in ([] if LUMP else part_a.splitlines()):
    if not line.strip().startswith("|"):
        in_schedule = False
        continue
    cells = [clean(c) for c in line.strip().strip("|").split("|")]
    if cells[0] == "Δόση":
        in_schedule = True
    elif in_schedule and re.fullmatch(r"\d+η", cells[0]):
        rows.append(cells[:5])
if LUMP:
    rows = [["Εφάπαξ", "Ημερομηνία Έναρξης", fee_m.group(1), fee_m.group(3), fee_m.group(4)]]
    for want in ("Εφάπαξ (ένα τιμολόγιο)", "Τρόπος πληρωμής"):
        if want not in ab:
            problems.append(f"approval sheet: {want!r} missing")
else:
    n_clause = re.search(r"5\.3 Η αμοιβή καταβάλλεται σε [^(]*\((\d+)\)", ca)
    if not n_clause or len(rows) != int(n_clause.group(1)):
        problems.append(f"instalment rows found: {len(rows)}, clause 5.3 says {n_clause and n_clause.group(1)}")
apara = [flat(x).strip() for x in at["word/document.xml"].split("\n")]

# payment rows: key terms (both languages) and the approval sheet, written out here independently
g1, g3, g4 = fee_m.group(1), fee_m.group(3), fee_m.group(4)
if LUMP:
    want_pay = [f"Εφάπαξ {g4} € ({g1} € + ΦΠΑ {g3} €), τιμολόγιο την Ημερομηνία Έναρξης, εξόφληση εντός {days} ημερών",
                f"Single payment of €{fee_b.group(4)} (€{fee_b.group(1)} + €{fee_b.group(3)} VAT), invoiced on the Start Date, payable within {days_b.group(1)} days of receipt of the invoice"]
    want_app = [["Τρόπος πληρωμής", "Εφάπαξ (ένα τιμολόγιο)"],
                ["Πληρωμή", f"Εφάπαξ {g4} €, τιμολόγιο την Ημερομηνία Έναρξης, εξόφληση εντός {days} ημερών (Άρθρα 5.3–5.4)"]]
else:
    r0 = rows[0] if rows else ["", "", "?", "?", "?"]
    want_pay = [f"{n_words} μηνιαίες δόσεις × {r0[4]} € ({r0[2]} € + ΦΠΑ {r0[3]} €), εξόφληση εντός {days} ημερών",
                f"{n_words_b} monthly instalments, payable within {days_b.group(1)} days of receipt of the invoice"]
    want_app = [["Τρόπος πληρωμής", f"{len(rows)} ισόποσες μηνιαίες δόσεις"],
                ["Πληρωμή", f"{len(rows)} μηνιαίες δόσεις × {r0[4]} €, μήνες 1–{len(rows)}, εξόφληση εντός {days} ημερών (Άρθρα 5.3–5.4)"]]
want_app.append(["Έγγραφα", "Ελληνικό (υπερισχύει) και αγγλικό, χωριστά έγγραφα (Άρθρο 12.7)"])
for w, paras, name in ((want_pay[0], paras_el, "Greek"), (want_pay[1], paras_en, "English")):
    if w not in paras:
        problems.append(f"{name} file: key-terms payment cell {w!r} missing or different")
for w in want_app:
    if not any(apara[i:i + 2] == w for i in range(len(apara))):
        problems.append(f"approval sheet: row {w!r} missing or different")

# tables of the approval sheet, read from the XML tree: cell text per row
def tables(root):
    out = []
    for tbl in root.iter(W + "tbl"):
        out.append([[flat(" ".join("".join(t.text or "" for t in p.iter(W + "t")) for p in tc.iter(W + "p"))).strip()
                     for tc in tr.findall(W + "tc")] for tr in tbl.findall(W + "tr")])
    return out


aroot = TREES.get((approval, "word/document.xml"))
atables = tables(aroot) if aroot is not None else []
sched = [t for t in atables if t and t[0][:2] == (["Πληρωμή", "Ημ/νία έκδοσης"] if LUMP else ["Δόση", "Ημ/νία έκδοσης"])]
if len(sched) != 1:
    problems.append(f"approval sheet: {len(sched)} schedule tables found")
elif [r[:5] for r in sched[0][1:]] != rows or any(r[5:] != ["", "☐"] for r in sched[0][1:]):
    problems.append(f"approval sheet: schedule rows {[r[:5] for r in sched[0][1:]]} differ from {rows}")

prepay = "Όροι προκαταβολής της ετήσιας αμοιβής από συνδεδεμένο μέρος τεκμηριωμένοι ως όροι ίσων αποστάσεων (π.χ. έκπτωση ή αιτιολόγηση)"
last_row = "Όλα τα πεδία [●] της σύμβασης έχουν συμπληρωθεί"
checks = [t for t in atables if t and t[0][:2] == ["#", "Έλεγχος"]]
if len(checks) != 1:
    problems.append(f"approval sheet: {len(checks)} checklist tables found")
else:
    body_rows = checks[0][1:]
    # the full list, written out here independently of the builder; the SLA figure comes from Annex 1 of the source
    sla = re.search(r"διαθεσιμότητας hosting: (\d+,\d+)%", ca)
    expected = [
        "Τεκμηρίωση ότι η τιμή είναι τιμή ίσων αποστάσεων (τιμοκατάλογος, συγκρίσιμες προσφορές, ώρες × τιμή) – άρθρο 50 ν. 4172/2013",
        "Το λογιστήριο έλεγξε αν απαιτείται φάκελος τεκμηρίωσης και συνοπτικός πίνακας ενδοομιλικών συναλλαγών (Κώδικας Φορολογικής Διαδικασίας, ισχύον άρθρο)",
        "Υπογράφοντες: δεν υπάρχει αυτοσύμβαση (άρθρο 235 ΑΚ) ή υπάρχει ρητή άδεια στα καταστατικά",
        "Πιστοποιητικό εκπροσώπησης ΓΕΜΗ για κάθε υπογράφοντα",
        "Εγκρίσεις εταιρικών οργάνων κάθε μέρους κατά τη νομική του μορφή (π.χ. συναλλαγή με συνδεδεμένο μέρος)",
        "Ηλεκτρονική τιμολόγηση / myDATA και στοιχεία τιμολόγησης Πελάτη (Άρθρο 5.8)",
        f"Η υποδομή καλύπτει διαθεσιμότητα {sla.group(1) if sla else '?'}% και κρίσιμη υποστήριξη 24/7 (Παράρτημα 1)",
        "Παράρτημα 3: κατάλογος υπεργολάβων επεξεργασίας συμπληρωμένος",
        "Παράρτημα 2: εύρος ελέγχων ασφάλειας συμπληρωμένο πριν από τον πρώτο έλεγχο",
    ] + ([prepay] if LUMP else []) + [last_row]
    want_rows = [[str(i + 1), t, "☐ / ☐", ""] for i, t in enumerate(expected)]
    if not sla:
        problems.append("Annex 1 availability figure not found in Part A")
    if body_rows != want_rows:
        bad = [i + 1 for i in range(max(len(body_rows), len(want_rows)))
               if i >= len(body_rows) or i >= len(want_rows) or body_rows[i] != want_rows[i]]
        problems.append(f"approval sheet: checklist differs from the expected {len(want_rows)} rows (rows {bad})")
for label, date, net, vat, gross in rows:
    want = [label, date, net, vat, gross]
    if not any(apara[i:i + 5] == want for i in range(len(apara))):
        problems.append(f"approval sheet: instalment row missing or different: {want}")
fee = re.search(r"ορίζεται σε ([\d.,]+) €", part_a)
term = re.search(r"για [^\s(]+ \((\d+)\) μήνες", part_a)
if fee and term:
    eur = lambda c: f"{c // 100:,}".replace(",", ".") + f",{c % 100:02d}"
    total, months, n = int(fee.group(1).replace(".", "").replace(",", "")), int(term.group(1)), len(rows)
    month = (total * 2 + months) // (2 * months)
    last = total - month * (months - 1)
    net_inst = int(rows[0][2].replace(".", "").replace(",", "")) if rows else 0
    deferred = net_inst * n - month * n
    for txt in (f"{eur(total)} € σε {months} μήνες", f"{eur(month)} € τον μήνα στους μήνες 1–{months - 1}",
                f"{eur(last)} € τον μήνα {months}", f"τέλος του μήνα {n} έχουν τιμολογηθεί {eur(deferred)} €",
                f"Τον μήνα 1 τιμολογείται εφάπαξ {rows[0][2]} €" if n == 1 else f"Στους μήνες 1–{n} τιμολογούνται {rows[0][2]} € τον μήνα",
                f"αναγνωρίζεται τον μήνα {months}." if n + 1 == months else f"αναγνωρίζεται στους μήνες {n + 1}–{months}."):
        if txt not in ab:
            problems.append(f"approval sheet: accrual text {txt!r} missing")
else:
    problems.append("fee or term not found in Part A")

# Annex 4, read here from the source and from each Word file: the same rows in both, every line quantity × price
# with a known unit and a bounded quantity, one total row equal to 5.1, each category equal to 5.2, both languages alike
def eur_c(s, loc):
    s = s.replace("*", "").strip()
    ok_ = re.fullmatch(r"\d{1,3}(\.\d{3})*,\d{2}", s) if loc == "el" else re.fullmatch(r"\d{1,3}(,\d{3})*\.\d{2}", s)
    return int(re.sub(r"[.,]", "", s)) if ok_ else None


def docx_tables(path, head0):
    """rows (lists of cell texts) of every table in the file whose first cell is head0"""
    out = []
    for tbl in TREES[(path, "word/document.xml")].iter(W + "tbl"):
        rows = [[flat("".join(t.text or "" for t in tc.iter(W + "t"))).strip() for tc in tr.findall(W + "tc")] for tr in tbl.findall(W + "tr")]
        if rows and rows[0] and rows[0][0] == head0:
            out.append(rows)
    return out


A4_UNITS = {"el": {"μήνας": "month", "μήνες": "month", "ώρα": "hour", "ώρες": "hour", "έτος": "year", "έτη": "year", "(εφάπαξ)": "once", "φορές": "once"},
            "en": {"month": "month", "months": "month", "hour": "hour", "hours": "hour", "year": "year", "years": "year", "(one-off)": "once", "times": "once"}}
A4_MAX = {"month": 12, "hour": 10000, "year": 1, "once": 100}
canon = {}
for lang, body, head, cats, loc, total, docx in (
        ("Greek", part_a, ["Υπηρεσία", "Κατηγορία", "Ποσότητα", "Τιμή μονάδας (€)", "Ποσό (€)"], ["Hosting", "Security Assessment", "Consulting"], "el", "Σύνολο", contract_el),
        ("English", part_b, ["Service", "Category", "Quantity", "Unit price (€)", "Amount (€)"], ["Hosting", "Security assessment", "Consulting"], "en", "Total", contract_en)):
    tl = [l.strip() for l in body.splitlines() if l.strip().startswith("|")]
    start = [i for i, l in enumerate(tl) if [clean(c) for c in l.strip("|").split("|")][0] == head[0]]
    if len(start) != 1:
        problems.append(f"{lang} Annex 4 table not found exactly once")
        continue
    if [clean(c) for c in tl[start[0]].strip("|").split("|")] != head:
        problems.append(f"{lang} Annex 4 table head is not {' | '.join(head)}")
    a4 = []
    for l in tl[start[0] + 2:]:
        cells = [clean(c) for c in l.strip("|").split("|")]
        if len(cells) != 5:
            break
        a4.append(cells)
    if len(a4) < 2:
        problems.append(f"{lang} Annex 4 has no service rows")
        continue
    # the Word file has this table once, with exactly these rows
    dt = docx_tables(docx, head[0])
    if len(dt) != 1 or dt[0] != [head] + a4:
        problems.append(f"{lang} Annex 4: the table in the Word file differs from the source ({len(dt)} tables)")
    total_row, lines4 = a4[-1], a4[:-1]
    if total_row[0] != total or any(total_row[1:4]) or any(c[0] == total for c in lines4):
        problems.append(f"{lang} Annex 4: the last row must be the only {total} row, with the amount only")
    sums, lines_c = [0, 0, 0], []
    for c in lines4:
        q = re.fullmatch(r"(\d{1,6}) (.+)", c[2])
        unit = A4_UNITS[loc].get(q.group(2)) if q else None
        pr, am = eur_c(c[3], loc), eur_c(c[4], loc)
        if c[1] not in cats or not unit or pr is None or am is None or not 1 <= int(q.group(1)) <= A4_MAX[unit] or int(q.group(1)) * pr != am:
            problems.append(f"{lang} Annex 4 line {c[0]!r}: category, quantity, unit, quantity × price or amount wrong")
            continue
        sums[cats.index(c[1])] += am
        lines_c.append((cats.index(c[1]), int(q.group(1)), unit, pr, am))
    canon[loc] = lines_c
    fee5 = re.search(r"5\.1 [^\n]*?ορίζεται σε ([\d.]+,\d{2}) €", ca) if loc == "el" else re.search(r"5\.1 [^\n]*? is €([\d,]+\.\d{2}), plus", cb)
    fee_c = eur_c(fee5.group(1), loc) if fee5 else None
    if fee_c is None or eur_c(total_row[4], loc) != fee_c or sum(sums) != fee_c:
        problems.append(f"{lang} Annex 4: lines or total row do not equal the 5.1 fee")
    sp5 = re.search(r"5\.2 [^\n]*?Hosting (\S+) €, Security Assessment (\S+) €, Consulting (\S+) €\.", ca) if loc == "el" else \
        re.search(r"5\.2 [^\n]*?Hosting €(\S+), Security assessment €(\S+), Consulting €(\S+?)\.(?:\s|$)", cb)
    if not sp5 or [eur_c(x, loc) for x in sp5.groups()] != sums:
        problems.append(f"{lang} Annex 4: category sums {sums} do not equal clause 5.2")
if canon.get("el") != canon.get("en"):
    problems.append("Annex 4: the Greek and English lines differ (category, quantity, unit, price or amount)")

# start date (6.1) and fee split (5.2) on the approval sheet, read here from the source text
BLANKS = ("[●]", "……………………")
import calendar
st = re.search(r"6\.1 Η Σύμβαση ισχύει από την (.+?) \(η «Ημερομηνία Έναρξης»\) για (.+?) μήνες", ca)
st_b = re.search(r"6\.1 This Agreement is effective from (.+?) \(the “Start Date”\)", cb)
def real_date(sv):
    m = re.fullmatch(r"(\d{2})\.(\d{2})\.(\d{4})", sv)
    if not m:
        return None
    dd, mm, yy = map(int, m.groups())
    return (dd, mm, yy) if 2000 <= yy <= 2100 and 1 <= mm <= 12 and 1 <= dd <= calendar.monthrange(yy, mm)[1] else None
if not st or not st_b:
    problems.append("6.1 start date not found in Part A or Part B")
else:
    sv, sv_b = st.group(1), st_b.group(1)
    start = real_date(sv)
    if not ((sv == "[ημερομηνία]" and sv_b == "[date]") or (start and sv_b == sv)):
        problems.append(f"6.1 start date must be a real dd.mm.yyyy date, the same in both texts, or the placeholder in both: {sv!r} / {sv_b!r}")
    shown = [sv] if start else list(BLANKS)
    if not any(apara[i:i + 2] == ["Διάρκεια", f"{st.group(2)} μήνες από την Ημερομηνία Έναρξης {x} (Άρθρο 6.1)"] for x in shown for i in range(len(apara))):
        problems.append(f"approval sheet: start date row does not show {shown[0]!r}")
    if not LUMP:
        rows_en = []
        for line in part_b.splitlines():
            if line.strip().startswith("|"):
                cells = [clean(c) for c in line.strip().strip("|").split("|")]
                if re.fullmatch(r"\d+(st|nd|rd|th)", cells[0]):
                    rows_en.append(cells[:5])
        if len(rows_en) != len(rows):
            problems.append(f"English schedule has {len(rows_en)} rows, Greek {len(rows)}")
        for lang, rr, first, ph in (("Greek", rows, "Ημερομηνία Έναρξης", "[ημερομηνία]"), ("English", rows_en, "Start Date", "[date]")):
            for i, r in enumerate(rr):
                if i == 0:
                    want = first
                elif start:
                    dd, mm, yy = start
                    y2, m2 = yy + (mm - 1 + i) // 12, (mm - 1 + i) % 12 + 1
                    want = f"{min(dd, calendar.monthrange(y2, m2)[1]):02d}.{m2:02d}.{y2}"
                else:
                    want = ph
                if r[1] != want:
                    problems.append(f"{lang} instalment {i + 1}: invoice date {r[1]!r}, expected {want!r}")
sp = re.search(r"5\.2 [^\n]*?Hosting (\S+) €, Security Assessment (\S+) €, Consulting (\S+) €\.", ca)
split_t = [t for t in atables if t and t[0][:2] == ["Υπηρεσία", "Καθαρή αξία (€)"]]
if not sp or len(split_t) != 1:
    problems.append("5.2 split or the approval split table not found")
else:
    amounts = list(sp.groups())
    rows_b = split_t[0][1:4]
    labels = ["Φιλοξενία (hosting)", "Αξιολόγηση ασφάλειας", "Συμβουλευτικές υπηρεσίες"]
    if len(split_t[0]) != 5 or [r[0] for r in rows_b] != labels:
        problems.append(f"approval sheet: split table must have the rows {labels} and a total row")
    fee_s = fee.group(1) if fee else "?"
    if split_t[0][-1] != ["Σύνολο", fee_s, "100", ""]:
        problems.append(f"approval sheet: split total row {split_t[0][-1]} should be ['Σύνολο', {fee_s!r}, '100', '']")
    if all(re.fullmatch(r"\d{1,3}(\.\d{3})*,\d{2}", a) for a in amounts):
        c = [int(a.replace(".", "").replace(",", "")) for a in amounts]
        tot = sum(c)
        for r, a, ci in zip(rows_b, amounts, c):
            t10 = (ci * 1000 * 2 + tot) // (2 * tot)
            pct = f"{t10 // 10},{t10 % 10}" if t10 % 10 else str(t10 // 10)
            if r[1:3] != [a, pct]:
                problems.append(f"approval sheet: split row {r[:3]} should show {a} and {pct}%")
        fee_c = int(fee.group(1).replace(".", "").replace(",", "")) if fee else -1
        if tot != fee_c:
            problems.append("5.2 split does not add up to the 5.1 fee")
    elif any(r[1] not in BLANKS or r[2] not in BLANKS for r in rows_b):
        problems.append("approval sheet: split rows show amounts that 5.2 does not have")

print(f"source units: {len(units)}, missing or out of order: {len(missing)}, notes lines checked: {len(notes)}, "
      f"leaks: {len(leaks)}, approval problems: {len(problems)}")
for u in missing[:20]:
    print("  MISSING:", printable(u)[:140])
for x in leaks + problems:
    print("  PROBLEM:", printable(x))
sys.exit(1 if missing or leaks or problems else 0)
