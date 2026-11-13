#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
if ! command -v node >/dev/null 2>&1; then
  if [[ -x /tmp/chibi-runtime/bin/node ]]; then
    export PATH="/tmp/chibi-runtime/bin:$PATH"
  else
    echo 'Install Node.js 22.12+ and npm, then run this script again.' >&2
    exit 1
  fi
fi
if [[ ! -d node_modules ]]; then
  npm ci
fi
exec npm run dev -- "$@"
