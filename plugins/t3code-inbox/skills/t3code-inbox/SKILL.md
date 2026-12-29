---
name: t3code-inbox
description: Switch bb's sidebar between the T3 Code style inbox and bb's thread list, show or reset the inbox's thread card layout, or keep threads out of the inbox, with `bb t3code-inbox`. Use when the user asks to show or hide the inbox sidebar, switch back to the normal thread list, reset how thread cards look, or stop a plugin's threads from showing in the inbox.
---

# T3 Code Inbox

The T3 Code Inbox plugin replaces bb's sidebar thread list with an inbox: Pinned, then threads that need the user (oldest first), a Working shelf, a Snoozed section (threads the user snoozed until a wake time; shown only when one is), a Hidden section, and Archived threads.

## Commands

- `bb t3code-inbox view` prints `inbox` or `threads`.
- `bb t3code-inbox view inbox` shows the inbox. `bb t3code-inbox view threads` shows bb's thread list.
- `bb t3code-inbox layout` prints the card layout, one line per row (`top`, `middle`, `bottom`, `hidden`).
- `bb t3code-inbox layout reset` restores the default layout.
- `bb t3code-inbox hidden` prints the rules that keep threads out of the inbox.
- `bb t3code-inbox hidden add|remove origin <plugin-id>` keeps the threads a plugin created out of the inbox, or lets them back in. The plugin id is the thread's `originPluginId`, for example `my-plugin`.
- `bb t3code-inbox hidden add|remove section <section-id>` does the same for a thread section.

A thread that matches a rule goes to the Hidden section (running threads first), not the inbox or Working, and to Archived after it is archived. The rules do not change the threads.

## Rules

- Switch the view only when the user asks. It changes their sidebar on every client.
- Change the hidden rules only when the user asks.
- Change the card layout only by `layout reset`. For other changes, tell the user to open **Inbox: customize thread cards** in the command palette.
