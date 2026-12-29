# T3 bb plugins

[bb](https://getbb.app) plugins that bring [T3 Code](https://github.com/pingdotgg/t3code)'s look, inbox and inline HTML pages to bb. Install only the ones you want.

| Plugin | What it does | Needs bb |
| --- | --- | --- |
| [t3code-inbox](plugins/t3code-inbox) | Replaces the sidebar thread list with a T3 Code style inbox: threads that need you on top, with snooze and thread cards you lay out yourself. | 0.50+ |
| [t3-code-themes](plugins/t3-code-themes) | T3 Code's Nightly palette and a choice of 21 sidebar backdrops. | 0.46+ |
| [t3-code-viz](plugins/t3-code-viz) | Lets agents show interactive HTML pages (charts, reports, mockups) inline in a thread. | 0.45+ |
| [thread-icon](plugins/thread-icon) | Shows each thread's project icon in the sidebar. The inbox uses these icons too when it is installed. | 0.45+ |

## Install

Add this repo to bb as a marketplace once, then install the plugins you want:

```sh
bb marketplace add git:github.com/mcreenan/t3-bb-plugins@main

bb plugin install t3code-inbox@t3-bb-plugins
bb plugin install t3-code-themes@t3-bb-plugins
bb plugin install t3-code-viz@t3-bb-plugins
bb plugin install thread-icon@t3-bb-plugins
```

To get new releases, run `bb plugin update --all`.

### From a checkout

Use this to change a plugin or try unreleased code. It needs Node.js 22 or later.

> [!TIP]
> [Fork this repo](https://github.com/mcreenan/t3-bb-plugins/fork) first and install from your fork. Your changes then have a home, and you choose when to pull in updates from here.

```sh
git clone https://github.com/<your-username>/t3-bb-plugins.git
cd t3-bb-plugins/plugins/t3code-inbox   # or another plugin
npm ci
bb plugin build
bb plugin install "$PWD"
```

After you change the code, run `bb plugin build` and `bb plugin reload t3code-inbox`.

## Develop

Read [docs/CONVENTIONS.md](docs/CONVENTIONS.md) first.

```sh
scripts/check.sh                 # check, typecheck, test and build every plugin
scripts/check.sh t3code-inbox    # only this one
scripts/check.sh --no-build      # on a machine without bb
scripts/sync-shared.sh           # after you edit packages/shared/src
```

CI runs `scripts/check.sh --no-build` on every push to `main` and every pull request. After a push to `main`, the Release workflow raises the version of each changed plugin and tags it.

## License

[MIT](LICENSE). Parts of t3-code-viz, t3-code-themes and t3code-inbox are ported from or modeled on T3 Code, © 2026 T3 Tools Inc., also MIT. Each plugin's `NOTICE` file has the details. This project is not affiliated with T3 Tools.
