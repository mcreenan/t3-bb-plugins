# T3 Code Inbox

T3 Code Inbox replaces bb's sidebar thread list with a [T3 Code](https://github.com/pingdotgg/t3code) style inbox. There are no project or section groups.

- **Pinned**: pinned threads, at the top, in your pin order.
- **Inbox**: threads that are idle or need you. The oldest is at the top. A card does not move until you archive it or send it a message. When the agent stops, the card comes back at the bottom.
- **Working**: threads that run and do not need you, at the bottom of the sidebar, newest first. A card stays here 2 seconds after its turn ends, so it does not flicker between sections.
- **Snoozed**: threads you snoozed, soonest wake first, with the time left until each wakes. Collapsed by default, and not shown when nothing is snoozed. See [Snooze a thread](#snooze-a-thread).
- **Hidden**: threads that another surface handles. Running threads first, then the others, each newest first. Collapsed by default; when collapsed, its header shows how many are working. See [Keep threads out of the inbox](#keep-threads-out-of-the-inbox).
- **Archived**: newest first. Click the header to expand it in place; **Show more** loads the next 10.

Child threads fold into their root card. Their work shows in the root card's status and in its subagent count. Click **N child threads** at the bottom of the card to show them under it, with their title and age.

## Install

```sh
bb marketplace add git:github.com/mcreenan/t3-bb-plugins@main   # once
bb plugin install t3code-inbox@t3-bb-plugins
```

## Switch between the inbox and bb's thread list

- Click the inbox button in the sidebar footer.
- Or press ⌘⇧I (Ctrl+Shift+I elsewhere), or run **Inbox: switch between the inbox and the thread list** from the command palette (⌘⇧P). Change the key in Settings → Keyboard.
- Or run `bb t3code-inbox view inbox` (or `threads`).

The switch sets bb's `sidebar.threadListProvider` setting. Settings → Appearance → Sidebar shows the same choice.

## Thread cards

Each card has three lines: Top, Middle and Bottom. To choose which elements show, on which line and in what order, open **Inbox: customize thread cards** from the command palette, or Settings → Plugins → T3 Code Inbox → **Customize cards**.

- Drag elements between the lines. Elements on Hidden do not show. The title cannot be hidden.
- Keyboard: focus an element, then use the arrow keys. Left and Right move it in its line. Up and Down move it to another line.
- Environment and Branch have a Wide and a Compact form. The title has One line and Wrap.
- **Spacer** pushes the elements after it to the end of the line. You can add more than one.
- **Keep empty** keeps a line's height when nothing on it shows, so all cards have the same height.
- The preview shows your real threads. Drag the handle on its right edge to try other sidebar widths.

| Element | Shows |
| --- | --- |
| Thread title | The title. Read threads are dimmer than unread ones. |
| Project icon | The icon from [Thread Icon](../thread-icon), else the first letter of the project on a colored tile. |
| Project name | The project. |
| Environment | The machine (or environment) the thread runs on. |
| Branch and worktree | The branch, with a worktree icon for a worktree. |
| Running terminals | The number of running background commands. |
| Running subagents | The number of background agents and working child threads. |
| Pull request | bb's pull request badge and other plugins' row badges. |
| Provider | The agent provider's icon. |
| Time and status | The status when there is one, else the time since the thread last needed you. |

The default is T3 Code's: project icon, project name and time on top; the title in the middle; branch, terminals, subagents, pull request and provider at the bottom.

Status colors are T3 Code's: blue **Working 5s**, indigo **Needs input**, emerald **Done** (unread), red **Failed**, violet **Plan ready**, blue **Woke** (a snooze ended). A card with an unsent draft gets an amber pencil and an amber tint.

Hover a card to show **Snooze** (the clock) and **Archive** (a toast offers Undo). An archived row shows **Unarchive**. Hold the pointer on a card to see its title, project, machine, branch and provider. Right-click a card for bb's thread menu (rename, pin, unpin, archive, delete and plugin actions).

## Snooze a thread

Hover a card, click the clock, and choose when the thread comes back: **In 1 hour**, **This evening** (6 PM, while it is more than an hour away), **Tomorrow** (9 AM) or **Next week** (Monday 9 AM). The thread goes to the Snoozed section. Hover a snoozed row and click **Wake** to bring it back now.

A snoozed thread comes back early when it asks a new question, needs an approval or fails. It stays snoozed while it works or when a run finishes.

When a snooze ends, the card shows a blue **Woke** status until you open the thread. To clear it without opening the thread, click the blue alarm clock on the card and choose **Dismiss Woke**.

Snoozes are kept by the plugin, not on the thread, so all your clients show the same ones.

## Keep threads out of the inbox

Some threads are handled somewhere else, for example by another plugin with its own page. To keep them out of the inbox, open Settings → Plugins → T3 Code Inbox and select:

- **Created by plugin**: the plugin that created the thread.
- **Filed in section**: the thread section the thread is in.

A thread that matches a rule goes to the Hidden section, not the inbox or Working, and to Archived after it is archived. Running threads show first in Hidden. A pinned thread that matches a rule also goes to Hidden. The rules do not change the threads. Nothing is hidden by default.

## CLI

```sh
bb t3code-inbox view                 # inbox or threads
bb t3code-inbox view inbox           # show the inbox
bb t3code-inbox view threads         # show bb's thread list
bb t3code-inbox layout               # the card layout, line by line
bb t3code-inbox layout reset         # back to the default layout
bb t3code-inbox hidden               # the rules that keep threads out of the inbox
bb t3code-inbox hidden add origin my-plugin
bb t3code-inbox hidden remove section sec_abc123
```

## RPC

| Method | Input | Output |
| --- | --- | --- |
| `version` | `null` | `{ id, version, contract }` |
| `layout` | `null` | `{ top, middle, bottom, hidden, keep }`; each item is `id` or `id:form` |
| `layout.set` | a layout | the cleaned layout that was saved |
| `layout.reset` | `null` | the default layout |
| `hidden` | `null` | `{ origins, sections }`: plugin ids and section ids kept out of the inbox |
| `hidden.set` | `{ origins, sections }` | the cleaned rules that were saved |
| `snoozes` | `null` | `{ [threadId]: { until, at } }`: wake time and snooze time, epoch ms |
| `snooze` | `{ threadId, until }` | all snoozes |
| `unsnooze` | `{ threadId }` | all snoozes; wakes the thread, or clears its Woke status |
| `icons` | `{ projectIds }` | `{ ok, error?, projects }` from `thread-icon`; empty when it is not installed |

A layout, rules or snooze change publishes `t3code-inbox.changed`.

## Works with

- [thread-icon](../thread-icon): project icons on the cards. Without it, cards show a letter tile.
- bb's GitHub PR Status plugin: the pull request badge.

## Develop

```sh
npm install --include=dev
npm test
bb plugin dev
```
