#!/bin/sh
# macOS: double-click to try the form with fictional data: a demo provider, client, catalog and contract template
# (4_demo). Linux: "npm run demo" in the kit's folder. Windows: double-click start-demo.bat.
# The demo never reads or writes your own data folder. It works in a folder of its own under the kit's working folder
# (SAK_DEMO_DIR names another one): provider, client, catalog and template are made again from 4_demo at every start,
# and contracts built in the demo stay in its own contracts folder. This script writes nothing itself: the form checks
# the demo folder and sets every place it uses before it reads or writes anything (2_form/demo.js).
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1
NODE=/opt/homebrew/bin/node
[ -x "$NODE" ] || NODE=/usr/local/bin/node
[ -x "$NODE" ] || NODE=$(command -v node)
[ -x "$NODE" ] || { echo "Node.js was not found (looked in /opt/homebrew/bin, /usr/local/bin and the PATH). Install it from https://nodejs.org"; exit 1; }
exec "$NODE" "$DIR/server.js" --demo
