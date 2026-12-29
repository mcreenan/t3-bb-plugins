Ask an agent for a chart, report, comparison or mockup, and the page appears in its reply. It has no frame around it, uses your bb theme and fonts, and is as tall as its content. Pages can run scripts, so charts and controls work in place.

## What you get

- An `html_render` tool that agents use to put a page in a reply.
- A full-screen view with zoom. The page keeps its state.
- An `html_preview` tool that takes a screenshot of a page, for when you ask an agent to check its work.
- A `t3-html-renders` skill that tells agents how to build pages that fit the thread.

## How it works

Pages run in an isolated frame that cannot read your bb session. The plugin rejects pages with fixed colors, other fonts or viewport heights, and tells the agent what to fix.

## Requirements

The first `html_preview` downloads a pinned headless Chrome into the plugin's storage. `html_render` works without it. Pages and previews can load content from public websites.

The page tools and browser controls are ported from [T3 Code](https://github.com/pingdotgg/t3code).
