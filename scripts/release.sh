#!/bin/bash
# Release one plugin (or every plugin) at a version: set package.json, check, update the marketplace range when the
# major/minor moves, commit "<id> <version>", tag "<id>/v<version>". Pushes the commit and the tag(s) only with --push.
#   scripts/release.sh <name> <version> [--push]     e.g. scripts/release.sh thread-icon 0.1.3
#   scripts/release.sh --all <version> [--push]      first release of every plugin, one commit, one tag per plugin
# <name> is the folder under plugins/. <id> is the package name minus "bb-plugin-" (thread-icon).
# Refuses when the tree has changes other than the files it writes, when a tag already exists, or when check.sh fails.
# bb refuses a tag that moved, so a fix is always a new version: never retag.
# Env: RELEASE_SKIP_CHECK=1 skips scripts/check.sh (for rehearsals only); RELEASE_CHECK_ARGS adds flags to check.sh
# (e.g. --no-build).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

usage() { echo "usage: scripts/release.sh <name> <version> [--push] | scripts/release.sh --all <version> [--push]" >&2; exit 2; }
die() { echo "release: $*" >&2; exit 1; }

[ $# -ge 2 ] || usage
target="$1"; version="$2"; push=0
shift 2
for a in "$@"; do
  case "$a" in
    --push) push=1 ;;
    *) usage ;;
  esac
done
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "version must be X.Y.Z (got $version)"
git rev-parse --git-dir >/dev/null 2>&1 || die "not a git repository: $root"

names=()
if [ "$target" = "--all" ]; then
  for p in plugins/*/; do [ -f "$p/package.json" ] && names+=("$(basename "$p")"); done
else
  [ -f "plugins/$target/package.json" ] || die "no plugin: plugins/$target"
  names=("$target")
fi

plugin_id() { node -e 'const n=require(process.argv[1]).name; process.stdout.write(n.replace(/^bb-plugin-/, ""))' "$root/plugins/$1/package.json"; }

# The files this release may change; anything else dirty refuses.
allowed=("marketplace.json")
ids=()
for n in "${names[@]}"; do
  allowed+=("plugins/$n/package.json")
  if [ -f "plugins/$n/package-lock.json" ]; then allowed+=("plugins/$n/package-lock.json"); fi
  ids+=("$(plugin_id "$n")")
done

dirty=0
while IFS= read -r line; do
  [ -n "$line" ] || continue
  path="${line:3}"
  ok=0
  for f in "${allowed[@]}"; do [ "$path" = "$f" ] && ok=1; done
  if [ $ok -eq 0 ]; then echo "  dirty: $line" >&2; dirty=1; fi
done < <(git status --porcelain --untracked-files=all)
[ $dirty -eq 0 ] || die "the working tree has changes this release does not make; commit or stash them first"

for id in "${ids[@]}"; do
  tag="$id/v$version"
  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then die "tag $tag already exists (bb refuses a moved tag; release a new version)"; fi
  if [ $push -eq 1 ] && git ls-remote --exit-code --tags origin "refs/tags/$tag" >/dev/null 2>&1; then
    die "tag $tag already exists on origin"
  fi
done

# Set versions and the marketplace ranges.
for i in "${!names[@]}"; do
  n="${names[$i]}"; id="${ids[$i]}"
  # package.json, and the committed package-lock.json (npm install in check.sh would rewrite its version otherwise)
  node - "$root/plugins/$n/package.json" "$root/plugins/$n/package-lock.json" "$version" <<'JS'
const fs = require("fs");
const [file, lock, version] = process.argv.slice(2);
const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
pkg.version = version;
fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
if (fs.existsSync(lock)) {
  const l = JSON.parse(fs.readFileSync(lock, "utf8"));
  l.version = version;
  if (l.packages && l.packages[""]) l.packages[""].version = version;
  fs.writeFileSync(lock, JSON.stringify(l, null, 2) + "\n");
}
JS
  node - "$root/marketplace.json" "$id" "$version" <<'JS'
const fs = require("fs");
const [file, id, version] = process.argv.slice(2);
const doc = JSON.parse(fs.readFileSync(file, "utf8"));
const entry = doc.plugins.find((p) => p.id === id);
if (!entry) { console.error(`release: ${id} is not in marketplace.json (add its entry first)`); process.exit(1); }
const git = entry.source && entry.source.git;
if (!git) { console.error(`release: ${id}'s marketplace entry has no git source`); process.exit(1); }
if (git.tagPrefix !== `${id}/`) { console.error(`release: ${id}'s tagPrefix is ${git.tagPrefix}, expected ${id}/`); process.exit(1); }
const [maj, min] = version.split(".");
const m = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(git.range || "");
// A caret range on 0.x pins the minor (^0.1.0 never reaches 0.2.0), so a new minor or major needs a new range;
// so does a range whose floor is above this version (a first release below the listed floor).
const above = m && m[1] === maj && m[2] === min && Number(m[3]) > Number(version.split(".")[2]);
if (!m || m[1] !== maj || m[2] !== min || above) {
  git.range = `^${version}`;
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  console.log(`marketplace: ${id} range -> ${git.range}`);
} else {
  console.log(`marketplace: ${id} range ${git.range} already covers ${version}`);
}
JS
done

if [ "${RELEASE_SKIP_CHECK:-0}" = "1" ]; then
  echo "check: skipped (RELEASE_SKIP_CHECK=1)"
else
  # shellcheck disable=SC2086
  scripts/check.sh ${RELEASE_CHECK_ARGS:-} "${names[@]}" || { git checkout -- "${allowed[@]}" 2>/dev/null || true; die "check failed; versions reverted"; }
fi

git add -- "${allowed[@]}"
if [ "$target" = "--all" ]; then msg="Release every plugin at $version"; else msg="${ids[0]} $version"; fi
if git diff --cached --quiet; then die "nothing to commit (is $version already the version?)"; fi
git commit -q -m "$msg"
tags=()
for id in "${ids[@]}"; do
  tag="$id/v$version"
  git tag -a "$tag" -m "$id $version"
  tags+=("$tag")
  echo "tagged $tag"
done
echo "committed: $(git log -1 --format='%h %s')"

if [ $push -eq 1 ]; then
  branch="$(git rev-parse --abbrev-ref HEAD)"
  git push origin "$branch"
  git push origin "${tags[@]}"
  echo "pushed $branch and ${#tags[@]} tag(s)"
else
  echo "not pushed. To publish: git push origin $(git rev-parse --abbrev-ref HEAD) && git push origin ${tags[*]}"
fi
