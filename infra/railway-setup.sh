#!/usr/bin/env bash
# Shutaf: railway setup (see infra/README.md). Linux / macOS / Git Bash / WSL.
# Usage: bash infra/railway-setup.sh [args]   (args go to railway-setup.mjs)
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js 22 or newer is needed: https://nodejs.org"; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=12)?0:1)' \
  || { echo "Node.js 22.12 or newer is needed (you have $(node -v))"; exit 1; }
echo "Installing the CLI tools for this script (first time: a minute)..."
npm install --no-audit --no-fund --loglevel=error
node railway-setup.mjs "$@"
