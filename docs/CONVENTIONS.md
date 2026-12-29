# Conventions for every plugin in this repo

## Layout

- `plugins/<name>/`: one plugin. The package name is `bb-plugin-<name>`, so the plugin id is `<name>`.
- `packages/shared/src/`: TypeScript that every plugin carries a copy of. bb refuses a server import that leaves the plugin folder, so edit it here, run `scripts/sync-shared.sh`, and import from the plugin's own `src/shared/`. The copies are committed; `scripts/check.sh` fails if one drifts.
- `dist/` and `node_modules/` are never committed.

## Every plugin

1. Is useful alone.
2. Serves RPC `version` (input `null`), which returns `{ id, version, contract }`. `contract` is the major version of the public API: RPC methods, CLI commands and realtime channels.
3. Calls another plugin only through `callPeer` in `src/shared/peers.ts`. A missing peer is a normal answer.
4. Validates RPC inputs and outputs, and agent tool parameters, with zod.
5. Reports its version with `packageVersion(import.meta.url)`, never by reading `./package.json` beside the module: a git install runs `dist/server.js`.

## Checking and releasing

- `scripts/check.sh [name...] [--no-build]` checks the shared copies and manifests, then installs, typechecks, tests and builds each plugin.
- Do not bump versions by hand. The Release workflow bumps and tags changed plugins after a push to `main`; a `Release: minor` or `Release: major` line in a commit message picks a larger bump. `scripts/release.sh` does the same for one plugin.
- bb refuses a moved tag, so a fix is always a new version.

## Commits

No AI attribution lines in commits or PRs.
