"use strict";
// Where the kit keeps things on this computer: the one place that decides it, on every system.
// Uses Node itself only. It reads names and links, never the contents of a file.
//
//   personal data   <home>/service-contract-data          (provider, catalog, template, word list, contracts)
//   working folder  Windows  <home>\AppData\Local\service-contract-kit
//                   macOS    <home>/Library/Caches/service-contract-kit
//                   others   <home>/.cache/service-contract-kit      (staging, LibreOffice profile, demo)
//
// Both belong to the user and are outside the kit, so a copy of the kit holds nobody's details.
// Order of precedence for every place: the variable of that one file or folder (SAK_PROVIDER_FILE, SAK_CONTRACTS, …),
// then the folder named by SAK_DATA_DIR (personal data) or SAK_WORK_DIR (working folder), then the places above.
// Whatever names a place, it is never inside the kit: the kit is what gets copied and published.
const fs = require("fs");
const os = require("os");
const path = require("path");

const KIT = path.resolve(__dirname, "..");

// the home folder the kit works with, and the home folder of the account itself, which a changed HOME does not move
function homes() {
  const h = [os.homedir()];
  try { h.push(os.userInfo().homedir); } catch (e) { /* an account without an entry: HOME is all there is */ }
  return [...new Set(h.filter(Boolean))];
}
const defaultData = (home) => path.join(home, "service-contract-data");
const defaultWork = (home, platform = process.platform) => (platform === "win32" ? path.join(home, "AppData", "Local", "service-contract-kit")
  : platform === "darwin" ? path.join(home, "Library", "Caches", "service-contract-kit")
    : path.join(home, ".cache", "service-contract-kit"));

// Is this the full path of a place, the same from wherever the kit is started? On Windows a path needs its drive
// (C:\data) or its server and share (\\server\share\data): "\data" means another folder on every drive.
function fullPath(v, platform = process.platform) {
  if (platform !== "win32") return path.posix.isAbsolute(v);
  return /^[a-zA-Z]:[\\/]/.test(v) || /^[\\/]{2}[^\\/]+[\\/]+[^\\/]+/.test(v);
}
// a folder named by a variable: its full path, or nothing when the variable is not set. A name that is not a full
// path is refused: it would mean another folder from every place the kit is started in.
function named(env, key) {
  const v = env[key];
  if (v === undefined || v === "") return null;
  if (!fullPath(v)) throw new Error(`${key} must be the full path of a folder (it is "${v}")`);
  return path.resolve(v);
}
const dataDir = (env = process.env) => named(env, "SAK_DATA_DIR") || defaultData(os.homedir());
const workDir = (env = process.env) => named(env, "SAK_WORK_DIR") || defaultWork(os.homedir());
// Every folder that is, or may be, somebody's real data: the usual folder, and the one SAK_DATA_DIR names. The privacy
// test compares the kit with all of them. The kit knows no other folder of any computer: data kept somewhere else is
// protected and compared when a variable names its place.
function protectedData(env = process.env) {
  const extra = named(env, "SAK_DATA_DIR");
  return [...new Set([...homes().map((h) => defaultData(h)), ...(extra ? [extra] : [])])];
}
// the places the environment names one by one: a file or a folder of personal data kept somewhere of its own
// (the demo's client file is on the list too: what a variable names before the demo starts is not the demo's to replace)
const ONE_BY_ONE = ["SAK_PROVIDER_FILE", "SAK_CATALOG_FILE", "SAK_TEMPLATE_FILE", "SAK_LEAK_WORDS_FILE", "SAK_CONTRACTS", "SAK_DEMO_CLIENT_FILE"];
const namedPlaces = (env = process.env) => ONE_BY_ONE.map((k) => env[k]).filter(Boolean).map((v) => path.resolve(v));
// everything the demo keeps out of: the folders above, and each place named one by one (asked before the demo sets
// those variables to its own places)
const protectedPlaces = (env = process.env) => [...new Set([...protectedData(env), ...namedPlaces(env)])];
// where the libraries (docx, marked, jszip) are looked for: the kit's own folder (npm ci), then the working folder
const libDirs = (env = process.env) => [path.join(KIT, "node_modules"), path.join(workDir(env), "node_modules")];

// the real place of a path: links followed as far as the path exists, the part that does not exist yet added as written
function real(p) {
  let cur = path.resolve(p);
  const rest = [];
  for (;;) {
    try { return path.join(fs.realpathSync.native(cur), ...rest); } catch (e) {
      if (e.code !== "ENOENT" && e.code !== "ENOTDIR") throw e;
      const up = path.dirname(cur);
      if (up === cur) return path.resolve(p);
      rest.unshift(path.basename(cur));
      cur = up;
    }
  }
}
// is a the folder b itself, or inside it? (capitals and the way an accented letter is stored do not count: the usual
// macOS and Windows disks do not tell them apart, and on a disk that does the answer errs on the careful side)
const same = (p) => p.normalize("NFC").toLowerCase();
function within(a, b) {
  const rel = path.relative(same(b), same(a));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

// A place is outside the kit as it is written and as it really is (a link outside the kit that leads into it is
// inside it). Returns the place, or throws.
function outsideKit(p, what) {
  if (within(p, KIT) || within(real(p), real(KIT))) throw new Error(`${what} cannot be inside the kit (${p}): the kit is what gets copied and published`);
  return p;
}
// The two trees of the working folder that the kit empties as it works (a build that ended, a lock left behind,
// LibreOffice's profile). Nothing personal may be kept in them: it would be cleared away with them.
const scratch = (env = process.env) => [path.join(workDir(env), "staging"), path.join(workDir(env), "lo-profile")];
function outsideScratch(p, what, env = process.env) {
  for (const s of scratch(env)) if (within(p, s) || within(real(p), real(s))) throw new Error(`${what} cannot be inside the kit's working folder (${p}): what is kept there is cleared away`);
  return p;
}
// the working folder holds contracts while they are built, and the demo: not in the kit either, and neither is
// where its two trees really are (a link in the working folder could lead them there)
function checkWork(env = process.env) {
  const w = outsideKit(workDir(env), "the working folder");
  for (const s of scratch(env)) outsideKit(s, "the working folder");
  return w;
}
// The personal data folder, checked without making anything: outside the kit, and when SAK_DATA_DIR names it, there
// already. A mistyped name must not quietly become a new, empty store (or a build without the private word list).
function checkData(env = process.env) {
  const dir = outsideScratch(outsideKit(dataDir(env), "the personal data folder"), "the personal data folder", env);
  // (its contracts folder too, before anything is made or changed there: it may be a link)
  outsideScratch(outsideKit(path.join(dir, "contracts"), "the contracts folder"), "the contracts folder", env);
  if (named(env, "SAK_DATA_DIR")) {
    let st = null;
    try { st = fs.statSync(dir); } catch (e) { /* not there */ }
    if (!st || !st.isDirectory()) throw new Error(`SAK_DATA_DIR names a folder that is not there: ${dir}`);
  }
  return dir;
}
// The personal data folder, ready for use, for the user alone. The usual folder is made on first use.
function readyData(env = process.env) {
  const dir = checkData(env);
  if (!named(env, "SAK_DATA_DIR")) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(dir, "contracts"), { recursive: true, mode: 0o700 });
  // (on Windows a folder under the user's own profile is already the user's alone, and these calls change nothing)
  for (const p of [dir, path.join(dir, "contracts")]) { try { fs.chmodSync(p, 0o700); } catch (e) { /* not ours to change */ } }
  return dir;
}

module.exports = { KIT, homes, defaultData, defaultWork, fullPath, dataDir, workDir, protectedData, namedPlaces, protectedPlaces, libDirs, real, within,
  outsideKit, scratch, outsideScratch, checkWork, checkData, readyData };
