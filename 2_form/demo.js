"use strict";
// Demo mode (server.js --demo): the form on fictional data, in a folder of its own.
// This file runs before anything that reads data is loaded and uses nothing but Node itself (and 3_build/paths.js,
// which is the same). It decides every place the demo reads or writes: none of them is taken from the environment
// except the demo folder itself (SAK_DEMO_DIR) and the working folder it is in by default (SAK_WORK_DIR), and that
// folder is refused, before anything is created or copied, when it is a personal data folder, is inside one, holds
// one, or leads into one through a link. Names are compared without regard to capitals (the usual macOS and Windows
// disks do not tell them apart).
// The personal data folder named by SAK_DATA_DIR is never the demo's: it is one more folder the demo keeps out of.
// So is every place the environment names one by one (SAK_PROVIDER_FILE, SAK_CONTRACTS, …): a file kept somewhere of
// its own is personal data too, and the demo folder may not be the folder that holds it.
// The demo folder is never inside the kit either: what is typed into the demo is not published with the kit.
const fs = require("fs");
const path = require("path");
const paths = require("../3_build/paths");

const SEED = ["provider", "catalog", "template", "client"];
// what the form reads or writes in demo mode, by the variable the rest of the kit looks at
const PLACES = { SAK_CONTRACTS: "contracts", SAK_PROVIDER_FILE: "provider.json", SAK_CATALOG_FILE: "catalog.json", SAK_TEMPLATE_FILE: "template.json",
  SAK_LEAK_WORDS_FILE: "leak-words.txt", SAK_DEMO_CLIENT_FILE: "client.json" };
// the copies a save makes next to a file
const BESIDE = [".bak", ".new", ".damaged"];
// the kit's working folder (the same place as in 3_build/make_contract.js): builds are staged there, in demo mode too
const RUNTIME = paths.workDir();
const working = (env) => { const w = paths.workDir(env); return [w, path.join(w, "staging"), path.join(w, "lo-profile")]; };

// The personal data to keep out of: the usual folder, under the home folder the kit works with (HOME) and under the
// home folder of the account itself, which a changed HOME does not move; the folder SAK_DATA_DIR names, when it
// names one; and every file or folder the environment names one by one.
const personalFolders = (env = process.env) => paths.protectedPlaces(env);

// the real place of a path: links followed as far as the path exists, the part that does not exist yet added as written
const real = paths.real;
// is a the folder b itself, or inside it? (capitals and the way an accented letter is stored do not count)
const within = paths.within;

// Decides whether a folder can be the demo's own. Reads names and links only: it creates and writes nothing.
// Returns the folder, or throws.
// The options are for the tests only (a made-up personal folder to keep out of as well, another working folder):
// nothing in the environment takes a personal folder off the list.
function checkDemo(env = process.env, opts = {}) {
  const personals = [...personalFolders(env), ...(opts.personal ? [path.resolve(opts.personal)] : [])];
  const dir = path.resolve(env.SAK_DEMO_DIR || path.join(paths.workDir(env), "demo"));
  const refuse = (what) => { throw new Error(`demo mode needs its own data folder; ${what} is in the personal data or leads into it`); };
  // in a personal folder, or holding one: as written and as it really is
  const touches = (p) => personals.some((q) => within(p, q) || within(real(p), real(q)) || within(q, p) || within(real(q), real(p)));
  // 1. the folder itself: not in the personal data, and not in the kit
  if (touches(dir)) refuse("the demo folder");
  if (within(dir, paths.KIT) || within(real(dir), real(paths.KIT))) throw new Error("demo mode needs its own data folder; the demo folder cannot be inside the kit");
  // 2. the working folder, where the demo's builds are staged: it must not lead into the personal data either
  for (const p of opts.working || working(env)) if (personals.some((q) => within(p, q) || within(real(p), real(q)))) refuse("the kit's working folder");
  if (!opts.working) {
    paths.checkWork(env);
    // … and nothing personal that the environment names may be inside the two trees the kit empties as it works
    const trees = paths.scratch(env);
    if (personals.some((q) => trees.some((p) => within(q, p) || within(real(q), real(p))))) throw new Error("demo mode needs its own data folder; personal data named in the environment is inside the kit's working folder, where it would be cleared away");
  }
  // 3. every place in the demo folder, and the copies a save makes beside a file: a link is refused wherever it leads,
  //    so is a file that has a second name somewhere (a hard link: writing it would write the other file too), and so
  //    is anything whose real place is outside the demo folder
  const D = real(dir);
  const entry = (p) => { try { return fs.lstatSync(p); } catch (e) { if (e.code !== "ENOENT" && e.code !== "ENOTDIR") throw e; return null; } };
  const linked = (st) => st && (st.isSymbolicLink() || (st.isFile() && st.nlink > 1));
  for (const n of [...Object.values(PLACES), ...Object.values(PLACES).filter((x) => x.endsWith(".json")).flatMap((x) => BESIDE.map((b) => x + b))]) {
    const p = path.join(dir, n);
    if (linked(entry(p)) || !within(real(p), D) || touches(p)) refuse(`${n} in the demo folder`);
  }
  // 4. the contracts made in earlier demo sessions are read again (numbers, "open a contract"): nothing under the
  //    contracts folder may be a link or a second name of another file, however deep
  (function walk(d) {
    let names;
    try { names = fs.readdirSync(d); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return; throw e; }
    for (const n of names) {
      const p = path.join(d, n), st = entry(p);
      if (linked(st) || !within(real(p), D)) refuse("an entry of the demo's contracts folder");
      if (st && st.isDirectory()) walk(p);
    }
  })(path.join(dir, PLACES.SAK_CONTRACTS));
  return dir;
}

// Checks the demo folder, makes it, copies the fictional data into it and returns the environment the form must run
// with. Throws, having written nothing into the personal data, when the folder is not the demo's own.
function prepareDemo(env = process.env, opts = {}) {
  const kit = opts.kit || path.resolve(__dirname, "..");
  const dir = checkDemo(env, opts);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  checkDemo(env, opts);   // again on the folder as it now is
  fs.mkdirSync(path.join(dir, PLACES.SAK_CONTRACTS), { recursive: true, mode: 0o700 });
  for (const p of [dir, path.join(dir, PLACES.SAK_CONTRACTS)]) fs.chmodSync(p, 0o700);
  // the fictional provider, client, catalog and template, made again from 4_demo at every start
  for (const n of SEED) {
    const to = path.join(dir, `${n}.json`);
    fs.copyFileSync(path.join(kit, "4_demo", `demo-${n}.json`), to);
    fs.chmodSync(to, 0o600);
  }
  return Object.fromEntries(Object.entries(PLACES).map(([k, n]) => [k, path.join(dir, n)]));
}

module.exports = { prepareDemo, checkDemo, personalFolders, real, within, PLACES, RUNTIME };
