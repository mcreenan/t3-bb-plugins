# T3 HTML renders for bb

This plugin shows interactive HTML pages inline in bb threads. It ports the page tools and browser controls from [T3 Code PR #15968](https://github.com/pingdotgg/t3code/pull/15968).

## Install the plugin

```sh
bb marketplace add git:github.com/mcreenan/t3-bb-plugins@main   # once
bb plugin install t3-code-viz@t3-bb-plugins
```

Start a new agent session after installation. Ask the agent to show a chart, report, gallery, or mockup inline.

The agent calls `html_render`, then puts the returned `::t3-html` directive in its final reply. bb cannot insert the page from the tool result alone.

The page is part of the reply. It has no frame around it, uses bb's live theme and fonts, and is as tall as its content. Hover over it and select **Open full screen** to enlarge and zoom it. The page keeps its state.

The plugin controls how pages look, so a personal HTML style guide does not change them. Publication rejects fixed colors, other fonts and viewport heights, and tells the agent what to fix. The frame also clears any background, border and padding from the page's outer elements.

For screenshot checks, ask the agent to use `html_preview`. The first preview installs pinned Chrome in plugin storage. Publication works without Chrome.

See the [agent instructions](skills/t3-html-renders/SKILL.md) for image input, layout, and limits. See the [security reference](SECURITY.md) for browser controls and limits.
