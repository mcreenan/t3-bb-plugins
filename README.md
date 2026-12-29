# T3 bb plugins

[bb](https://getbb.app) plugins that bring [T3 Code](https://github.com/pingdotgg/t3code)'s look, inbox and inline HTML pages to bb. Each one works on its own.

| Plugin | What it does |
| --- | --- |
| [t3-code-viz](plugins/t3-code-viz) | Shows interactive HTML pages (charts, reports, mockups) inline in a thread. |
| [t3-code-themes](plugins/t3-code-themes) | T3 Code's Nightly palette and a choice of 21 sidebar backdrops. |
| [t3code-inbox](plugins/t3code-inbox) | Replaces bb's sidebar thread list with a T3 Code style inbox. |
| [thread-icon](plugins/thread-icon) | Shows each thread's project icon in the sidebar. The inbox uses its icons when it is installed. |

## Install

From a checkout:

```sh
cd plugins/<name>
npm ci && bb plugin build && bb plugin install "$PWD" --yes
```

The `<name>@t3-bb-plugins` commands in the plugin READMEs work after you add the marketplace: `bb marketplace add git:github.com/mcreenan/t3-bb-plugins@main`. The repo is private, so the GitHub account that git uses needs access to it.

## Work on the plugins

Read [docs/CONVENTIONS.md](docs/CONVENTIONS.md) first.

```sh
scripts/check.sh [name...]     # shared copies and manifests in sync, then per plugin: install, typecheck, tests, build
scripts/check.sh --no-build    # the same without `bb plugin build` (a machine without bb)
scripts/sync-shared.sh         # after editing packages/shared/src
scripts/release.sh <name> <version> [--push]        # bump, check, commit "<id> <version>", tag <id>/v<version>
```

On GitHub, CI runs `scripts/check.sh --no-build` on every push and pull request, and the Release workflow bumps and tags changed plugins on every push to `main`.
