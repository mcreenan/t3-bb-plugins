#!/bin/bash
# Copy packages/shared/src into every plugin's src/shared/. bb refuses a server import that leaves the plugin folder
# (path installs), so each plugin carries its own copy. Edit packages/shared only; run this; check.sh fails on drift.
#   scripts/sync-shared.sh            copy into every plugin
#   scripts/sync-shared.sh --check    exit 1 if any copy differs
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/packages/shared/src"
status=0
for p in "$root"/plugins/*/; do
  [ -f "$p/package.json" ] || continue
  [ -f "$p/server.ts" ] || continue # skill-only plugins carry no code
  dest="$p/src/shared"
  if [ "${1:-}" = "--check" ]; then
    if ! diff -rq "$src" "$dest" >/dev/null 2>&1; then
      echo "drift: $(basename "$p")/src/shared differs from packages/shared/src (run scripts/sync-shared.sh)"
      status=1
    fi
  else
    rm -rf "$dest"
    mkdir -p "$dest"
    cp "$src"/*.ts "$dest"/
    printf '%s\n' "// GENERATED: copied from packages/shared/src by scripts/sync-shared.sh. Edit there, not here." > "$dest/README.ts"
  fi
done
exit $status
