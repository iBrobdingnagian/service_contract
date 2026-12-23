#!/bin/sh
# macOS: double-click to open the contract form in the browser (local only). Close this window to stop it.
# Linux: "npm start" in the kit's folder. Windows: double-click start.bat.
# Your details and contracts are kept outside the kit, in a folder of your own (3_build/paths.js says where).
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1
NODE=/opt/homebrew/bin/node
[ -x "$NODE" ] || NODE=/usr/local/bin/node
[ -x "$NODE" ] || NODE=$(command -v node)
[ -x "$NODE" ] || { echo "Node.js was not found (looked in /opt/homebrew/bin, /usr/local/bin and the PATH). Install it from https://nodejs.org"; exit 1; }
exec "$NODE" "$DIR/server.js"
