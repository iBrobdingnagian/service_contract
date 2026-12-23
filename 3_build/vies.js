"use strict";
// Name and address of a Greek business from the EU VIES public REST API.
// Only the 9-digit ΑΦΜ leaves the machine; no account or key is needed.
const { afmOk, validate } = require("./fill");

const VIES_URL = process.env.SAK_VIES_URL || "https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number";

// VIES gives the name as 'FULL NAME||SHORT' and the address as 'STREET   ZIP - CITY'; --- means not given.
// Characters the form refuses (quotes, brackets, control characters) are dropped so the result can be used as is.
function cleanVies(data) {
  const tidy = (s) => String(s || "").normalize("NFC").replace(/[\p{Cc}\p{Cf}«»“”"[\]{}|\\<>●`]/gu, " ").replace(/\s+/g, " ").trim();
  const real = (s) => { const t = tidy(s); return t === "---" ? "" : t; };
  const name = real(String(data.name || "").split("||")[0]);
  const parts = String(data.address || "").split(/\s{2,}|\n/).map(tidy).filter(Boolean);
  let address = "";
  if (parts.length && real(parts[0])) {
    const m = parts.length > 1 ? parts[parts.length - 1].match(/^(\d{4,5})\s*-\s*(.+)$/) : null;
    address = m ? `${parts.slice(0, -1).join(", ")}, ${m[1]} ${m[2]}` : parts.join(", ");
  }
  return { name, address };
}

const LIMIT = 200000;

// the body, read in pieces and cut off past LIMIT bytes
async function readLimited(res) {
  const reader = res.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT) { await reader.cancel(); throw new Error("answer too large"); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function lookup(afm) {
  const a = String(afm || "").replace(/\s/g, "").toUpperCase().replace(/^(EL|GR)/, "");
  if (!afmOk(a)) return { ok: false, msg: "Μη έγκυρο ΑΦΜ (9 ψηφία με σωστό ψηφίο ελέγχου)." };
  let res, text;
  try {
    res = await fetch(VIES_URL, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ countryCode: "EL", vatNumber: a }), signal: AbortSignal.timeout(20000), redirect: "error",
    });
    text = await readLimited(res);
  } catch (e) {
    return { ok: false, msg: "Το VIES δεν απάντησε σωστά. Δοκιμάστε ξανά ή συμπληρώστε με το χέρι." };
  }
  let data = null;
  try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
  if (!res.ok || !data || typeof data !== "object") return { ok: false, msg: `Το VIES απάντησε με σφάλμα (${res.status}). Συμπληρώστε με το χέρι.` };
  if (data.valid !== true) return { ok: false, msg: "Το ΑΦΜ δεν βρέθηκε ενεργό στο VIES. Συμπληρώστε επωνυμία και διεύθυνση με το χέρι." };
  const c = cleanVies(data);
  if (!c.name || !c.address) return { ok: false, msg: "Το ΑΦΜ είναι έγκυρο, αλλά το VIES δεν έδωσε και επωνυμία και διεύθυνση. Συμπληρώστε με το χέρι." };
  // the same checks the contract will get; a value they refuse is shown, not filled in
  const bad = validate({ cli_name: c.name, cli_address: c.address }, false).errors.filter((e) => e.key === "cli_name" || e.key === "cli_address");
  if (bad.length) return { ok: false, msg: `Το VIES έδωσε «${c.name}», «${c.address}», που δεν περνά τους ελέγχους της σύμβασης (${bad[0].msg}). Συμπληρώστε με το χέρι.` };
  return { ok: true, afm: a, ...c };
}

module.exports = { lookup, cleanVies, VIES_URL };
