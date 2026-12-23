#!/bin/bash
# Double-click to start Roadie on a Mac.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

if ! command -v node >/dev/null 2>&1; then
  echo "Roadie needs Node, which isn't installed yet."
  echo "Install it from https://nodejs.org, then open this file again."
  open "https://nodejs.org"
  read -r -p "Press Return to close."
  exit 1
fi

node scripts/start.mjs || read -r -p "Press Return to close."
