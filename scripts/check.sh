#!/bin/bash
# Check plugins: shared copies in sync, manifests agree, then per plugin: npm install, typecheck, tests, bb plugin build.
#   scripts/check.sh              every plugin
#   scripts/check.sh thread-icon  only these
#   scripts/check.sh --no-build   skip `bb plugin build` (a machine without bb: drift checks, typecheck, tests only)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
build=1
names=()
for a in "$@"; do
  case "$a" in
    --no-build) build=0 ;;
    -*) echo "unknown flag: $a" >&2; exit 2 ;;
    *) names+=("$a") ;;
  esac
done
if [ $build -eq 1 ] && ! command -v bb >/dev/null 2>&1; then
  echo "bb is not on PATH: install it (npm i -g bb-app) or pass --no-build" >&2
  exit 1
fi
scripts/sync-shared.sh --check
python3 - "$root" <<'PY'
import json, pathlib, sys
root = pathlib.Path(sys.argv[1])
market = json.load(open(root / "marketplace.json"))
index = json.load(open(root / ".bb" / "plugins.json"))
bad = []
for entry in market["plugins"]:
    git = entry["source"]["git"]
    pkg_path = root / git["subdir"] / "package.json"
    if not pkg_path.exists():
        bad.append(f"{entry['id']}: no {git['subdir']}/package.json")
        continue
    pkg = json.load(open(pkg_path))
    pid = pkg["name"][len("bb-plugin-"):] if pkg["name"].startswith("bb-plugin-") else pkg["name"]
    if pid != entry["id"]:
        bad.append(f"{entry['id']}: package name gives id {pid}")
    if git.get("tagPrefix") != f"{pid}/":
        bad.append(f"{entry['id']}: tagPrefix {git.get('tagPrefix')} should be {pid}/")
    major, minor, patch = (int(x) for x in pkg["version"].split("."))
    rmaj, rmin, rpat = (int(x) for x in git["range"].lstrip("^").split("."))
    if (major, minor) != (rmaj, rmin) or patch < rpat:
        bad.append(f"{entry['id']}: version {pkg['version']} is outside range {git['range']}")
# bb names a plugin skill after its folder; a server that selects the frontmatter name instead hides the skill.
for skill in sorted(root.glob("plugins/*/skills/*/SKILL.md")):
    folder = skill.parent.name
    name = next((l.split(":", 1)[1].strip().strip("'\"") for l in skill.read_text().splitlines() if l.startswith("name:")), None)
    if name != folder:
        bad.append(f"{skill.relative_to(root)}: frontmatter name {name!r} differs from its folder {folder!r} (bb's skill id)")
if bad:
    print("manifests:\n  " + "\n  ".join(bad))
    sys.exit(1)
print(f"manifests: ok ({len(market['plugins'])} marketplace entries, {len(index['plugins'])} in .bb/plugins.json)")
PY
if [ ${#names[@]} -eq 0 ]; then
  for p in plugins/*/; do names+=("$(basename "$p")"); done
fi
fail=0
for n in "${names[@]}"; do
  p="plugins/$n"
  [ -f "$p/package.json" ] || { echo "no plugin: $n"; fail=1; continue; }
  echo "== $n"
  (
    cd "$p" && npm install --silent --no-audit --no-fund && npx tsc && npm test --silent &&
      if [ $build -eq 1 ]; then bb plugin build . >/dev/null; fi
  ) || { echo "FAIL: $n"; fail=1; }
done
[ $build -eq 1 ] || echo "note: bb plugin build skipped (--no-build)"
exit $fail
