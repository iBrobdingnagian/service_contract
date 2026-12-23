"use strict";
// The programs the kit needs besides Node, found on this computer whatever the system: Python 3 (the independent
// check of a built contract), LibreOffice (PDF), the kit's libraries, and whatever opens a page or a folder.
// A program that is missing is named in Greek with what to do about it, before anything is built.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile, execFileSync } = require("child_process");
const { pathToFileURL } = require("url");
const { libDirs } = require("./paths");

const WIN = process.platform === "win32", MAC = process.platform === "darwin";

// a program by name on the PATH: its full path, or nothing
function onPath(name) {
  const ends = WIN ? (process.env.PATHEXT || ".COM;.EXE").split(";").filter(Boolean) : [""];
  for (const dir of (process.env.PATH || process.env.Path || "").split(path.delimiter).filter(Boolean))
    for (const e of ends) {
      const p = path.join(dir, name + e);
      try { if (fs.statSync(p).isFile()) return p; } catch (_) { /* not here */ }
    }
  return null;
}

// Python 3.8 or newer: { cmd, args } to put before a script, or null. Asked once; each candidate is really started,
// so a name that only offers to install Python (the Windows Store alias) is passed over.
// -I: nothing from the folder it runs in or from the environment is loaded. -X utf8: files and messages are UTF-8 on
// every system (Windows would otherwise read and print Greek in its own code page).
let py;
function python() {
  if (py !== undefined) return py;
  const cands = WIN ? [["py", ["-3"]], ["python", []], ["python3", []]]
    : [["/usr/bin/python3", []], ["/usr/local/bin/python3", []], ["/opt/homebrew/bin/python3", []], ["python3", []], ["python", []]];
  for (const [cmd, pre] of cands) {
    let out = "";
    try { out = execFileSync(cmd, [...pre, "-I", "-c", "import sys; print('%d.%d' % sys.version_info[:2])"], { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }); } catch (_) { continue; }
    const m = out.trim().match(/^(\d+)\.(\d+)$/);
    if (m && Number(m[1]) === 3 && Number(m[2]) >= 8) return (py = { cmd, args: [...pre, "-I", "-X", "utf8"], version: out.trim() });
  }
  return (py = null);
}

// LibreOffice's command-line program: its full path, or null
let lo;
function soffice() {
  if (lo !== undefined) return lo;
  const cands = WIN ? [...new Set([process.env.ProgramFiles, process.env["ProgramFiles(x86)"], "C:\\Program Files", "C:\\Program Files (x86)"].filter(Boolean))]
    .flatMap((p) => ["soffice.com", "soffice.exe"].map((n) => path.join(p, "LibreOffice", "program", n)))
    : MAC ? ["/Applications/LibreOffice.app/Contents/MacOS/soffice", path.join(os.homedir(), "Applications", "LibreOffice.app", "Contents", "MacOS", "soffice")]
      : ["/usr/bin/soffice", "/usr/bin/libreoffice", "/usr/local/bin/soffice", "/opt/libreoffice/program/soffice", "/snap/bin/libreoffice"];
  const there = (p) => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } };
  return (lo = cands.find(there) || onPath("soffice") || onPath("libreoffice") || null);
}
// LibreOffice works with a profile of the kit's own, so that it never waits for, or changes, the user's LibreOffice
const profileArg = (dir) => `-env:UserInstallation=${pathToFileURL(dir).href}`;

// one of the kit's libraries, wherever it was installed; throws when it is not there
const lib = (name) => require(require.resolve(name, { paths: libDirs() }));
const NEEDED = ["docx", "marked", "jszip"];

// what is missing on this computer, each with what to do: an empty list means a contract can be built
function missing() {
  const out = [];
  const gone = NEEDED.filter((n) => { try { require.resolve(n, { paths: libDirs() }); return false; } catch (_) { return true; } });
  if (gone.length) out.push(`Λείπουν οι βιβλιοθήκες του κιτ (${gone.join(", ")}): ανοίξτε ένα τερματικό στον φάκελο του κιτ και τρέξτε «npm ci»`);
  if (!python()) out.push("Δεν βρέθηκε η Python 3 σε αυτόν τον υπολογιστή (κάνει τον έλεγχο της σύμβασης): εγκαταστήστε την από το python.org και ξεκινήστε ξανά τη φόρμα");
  if (!soffice()) out.push("Δεν βρέθηκε το LibreOffice σε αυτόν τον υπολογιστή (φτιάχνει το PDF): εγκαταστήστε το από το libreoffice.org και ξεκινήστε ξανά τη φόρμα");
  return out;
}

// opens a page in the browser, or a folder in the file manager; done(error) when it could not be started
function open(target, done = () => {}) {
  const [cmd, args] = MAC ? ["/usr/bin/open", [target]] : WIN ? ["explorer.exe", [target]] : ["xdg-open", [target]];
  // explorer.exe answers 1 also when it opened the thing: on Windows that one answer is not a failure. Every other
  // error (no such program, not allowed, another exit code) is
  execFile(cmd, args, { windowsHide: true }, (e) => done(e && !(WIN && e.code === 1) ? e : null));
}

// Windows: a file or folder just written may be held for a moment by a virus scanner or the indexer, and renaming or
// removing it then fails (EPERM, EBUSY, EACCES). It is tried again for about two seconds, and only while `when` still
// says the failure can be of that kind. On other systems the first failure is final.
function patiently(fn, when = () => true) {
  for (let k = 1; ; k++) {
    try { return fn(); } catch (e) {
      if (!WIN || k >= 12 || !["EPERM", "EBUSY", "EACCES"].includes(e.code) || !when(e)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 180);
    }
  }
}
// options for fs.rmSync that give a held file the same patience
const RM = { recursive: true, force: true, maxRetries: WIN ? 10 : 0, retryDelay: 200 };

module.exports = { python, soffice, profileArg, lib, missing, open, onPath, patiently, RM, WIN };
