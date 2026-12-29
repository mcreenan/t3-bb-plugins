---
name: plugin-work
description: Change a plugin in this repo end to end - run the checkout as a dev install, make the change, get the user's approval, open the PR, then wait for merge and release and put the new stable version back. Use when the user asks to change, fix, add to or restyle a plugin under plugins/.
---

# Plugin work

One run takes a plugin from its stable install, through a dev install of this checkout, to the next stable release. Below, `<name>` is the folder under `plugins/`, and `<id>` is the plugin id: the package.json `name` without `bb-plugin-` (the same as `<name>`). Read `docs/CONVENTIONS.md` before the first edit.

The user's settings and data live with the install, so you move an install between sources with `bb plugin install <source> --yes`, which keeps them. `bb plugin remove` deletes settings, secrets, stored files and schedules; you run it only after the user says yes to that loss.

## 1. Record the stable install

Run `bb plugin list` and find `<id>@`. Note its `source:` line; it is the restore point if the work is abandoned.

- `path:` (a release folder): go to step 2.
- `git:` (a marketplace semver install): moving it to a path install needs `bb plugin remove`. Tell the user what it deletes, and stop until they choose. If they say yes, back up what they care about first (for example `bb plugin config <id>`), then remove it.
- Not installed: go to step 2. At the end you install the stable version only if the user wants it.

Done when you know the source and, for `git:`, have the user's answer.

## 2. Dev install from this checkout

```sh
cd plugins/<name> && npm ci && bb plugin build && bb plugin install "$PWD" --yes
```

Done when `bb plugin list` shows `<id>` running with `source: path:` this checkout.

If the install fails with "service … did not stop", run `bb plugin disable <id>`, the install again, then `bb plugin enable <id>`. If the plugin stays `degraded`, ask the user to restart bb; you leave bb running.

## 3. Make the change

Work on the current branch when it is a `bb/…` or other feature branch; on `main`, create one first. Follow `docs/CONVENTIONS.md`; for a change in `packages/shared`, run `scripts/sync-shared.sh` and dev install every plugin that copies the file. Leave `version` in package.json alone: the Release job bumps it.

After each round of edits:

```sh
scripts/check.sh <name> && (cd plugins/<name> && bb plugin build) && bb plugin reload <id>
```

Done when `scripts/check.sh <name>` passes and the reload exits 0. Check UI changes in a browser only when the user asks.

## 4. Ask for approval

Tell the user what changed and that the dev install is live, and ask them to try it. In the same message, show the draft PR title and body (format in step 5), and ask for one yes to commit, push and open it.

Changes requested: back to step 3. Abandoned: offer to put the step 1 source back with `bb plugin install <source> --yes`. Done when the user says yes.

## 5. Commit, push, open the PR

- Commit message: `<Plugin title>: <what changed>`, a short body with the why. No AI attribution lines (`docs/CONVENTIONS.md`). Add a `Release: minor` or `Release: major` line only when the user asks for that bump; the default is a patch.
- `git push -u origin HEAD`, then `gh pr create --base main`.
- PR body, the shape of recent PRs (`gh pr list --state merged --limit 3`):

  ```
  ## Summary

  <One sentence on what changes for the user.>

  - **<Area>:** <what it does now>

  ## Verification

  - `scripts/check.sh <name>` passes.
  - Ran as a dev install and checked <where>.
  ```

Give the user the PR link and tell them to get it reviewed and merged; you wait for it next.

## 6. Wait for the merge

Run this as a background command (in Claude Code, Bash with `run_in_background` and the longest timeout). If the timeout ends it, start it again.

```sh
until s=$(gh pr view <number> --json state --jq .state) && [ "$s" != OPEN ]; do sleep 60; done; echo "$s"
```

`CLOSED`: tell the user, offer the step 1 restore, and stop. Done when it prints `MERGED`.

## 7. Wait for the Release job

`.github/workflows/release.yml` runs on every push to `main`, bumps changed plugins and tags them `<id>/v<version>`.

```sh
sha=$(gh pr view <number> --json mergeCommit --jq .mergeCommit.oid)
until id=$(gh run list --workflow release.yml --commit "$sha" --json databaseId --jq '.[0].databaseId') && [ -n "$id" ]; do sleep 15; done
gh run watch "$id" --exit-status
```

Run it in the background too. A failed run: report the run URL and stop, with the dev install still in place. Done when `gh run watch` exits 0.

## 8. Install the new stable version

```sh
git fetch -q origin --tags
tag=$(git tag -l "<id>/v*" --sort=-v:refname | head -1)
git merge-base --is-ancestor "$sha" "$tag" && echo released
```

When the newest tag does not contain the merge commit, the job made no release for this plugin (it skips changes to only `.md` files and `package-lock.json`); install the newest tag anyway, since it now matches `main`.

Release folders live in `${BB_PLUGINS_RELEASES:-$HOME/p/t3-bb-plugins-releases}/<id>-v<version>`. Reuse a folder that already exists; otherwise build it from the tag:

```sh
dir="${BB_PLUGINS_RELEASES:-$HOME/p/t3-bb-plugins-releases}/<id>-v<version>"
mkdir "$dir" && git archive "$tag" plugins/<name> | tar -x --strip-components=2 -C "$dir"
(cd "$dir" && npm ci && bb plugin build) && bb plugin install "$dir" --yes
bb plugin rpc call <id> version
```

Done when `version` returns the new version and `bb plugin list` shows the release folder as the source.

## 9. Finish

Stop every background wait you started in this run, by its task id. Tell the user the new version is installed and the work is done.
