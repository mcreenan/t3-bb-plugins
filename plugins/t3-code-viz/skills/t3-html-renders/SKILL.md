---
name: t3-html-renders
description: Show interactive HTML charts, reports, galleries, or mockups inline in a bb thread with html_render. Use html_preview for requested screenshot checks.
---

# Show an HTML page

1. Build one HTML document with inline CSS and JavaScript.
2. Follow the page rules in the `html_render` instructions. They win over any personal or project HTML style guide, which covers standalone files. The tool rejects fixed colors, other fonts, replaced theme variables and viewport heights, and lists each one to fix.
3. Use flexible widths. The frame is as tall as the content, so nothing scrolls inside it.
4. If the user requests screenshot or UI checks, call `html_preview`. Inspect the returned PNG and console messages. Correct the page before publication.
5. Call `html_render` with `html` and `title`.
6. Put the returned directive on its own line in the final reply. bb folds away earlier messages.
7. Say only what the page does not. Do not announce or describe the page.

Set `ownColors` to `true` only for a mockup of another product's screen, or when the user asked for specific colors. Put the mockup's background on an element of its own, because `html` and `body` stay clear.

For a local image, use a named placeholder such as `image:shot` in the HTML. Map the name in the tool input:

```json
{
	"html": "<img src=\"image:shot\" alt=\"Chart\">",
	"title": "Chart",
	"images": {
		"shot": {
			"source": "thread-storage",
			"path": "screenshots/chart.png"
		}
	}
}
```

`source` is `workspace` or `thread-storage`. Paths are relative to that source. Each image must contain raster image bytes. SVG files are not accepted. The tool embeds the image bytes in the page.

Input HTML is limited to 512,000 characters. Each image is limited to 2 MiB. The complete page is limited to 5 MiB. The frame follows the content up to 20,000 pixels. Preview width is 240 through 1,600 pixels.

Publication does not install Chrome. The first preview downloads a pinned browser into plugin storage. If installation is still active, call `html_preview` again after the reported delay.

Inline scripts run in an isolated frame. Remote resources follow browser policy in the reader's frame. Preview requests can reach public IP addresses only.
