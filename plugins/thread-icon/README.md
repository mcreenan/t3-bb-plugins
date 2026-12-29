# Thread Icon

Shows the icon of each thread's project at the start of its row in the bb sidebar.
The project picker under the prompt box shows the same icons, on its button and in its menu.

## Install

```sh
bb marketplace add git:github.com/mcreenan/t3-bb-plugins@main   # once
bb plugin install thread-icon@t3-bb-plugins
```

## How the icon is chosen

1. A custom icon that you set for the project, in Settings → Plugins → Thread Icon.
2. An icon that the plugin finds in the project's repository. The plugin looks for
   `favicon.{svg,png,ico}`, `icon.{svg,png}`, `logo.{svg,png}`, and
   `apple-touch-icon.png` in the root and in `public/`, `static/`, `assets/`,
   `src/`, `app/`, `src/app/`, `web/public/`, `resources/`, `build/`, `.github/`,
   and `docs/`. If it finds none of these, it searches the repository for files named
   `favicon*` or `logo*`.
3. The first letter of the project name on a colored tile.

The plugin scans a project the first time it sees one and again each time a
thread starts in it. Files larger than 150 KB are ignored. To scan again, click
the refresh button next to a project in the settings.

## Custom icons

To open the icon picker, do one of these:

- Right-click a thread's icon in the sidebar.
- Run **Change project icon** from the command palette. It changes the icon of the
  project that is in view.
- In the settings, click **Change** next to a project.

You can pick:

- **Icon**: one of about 120 [Lucide](https://lucide.dev) icons (ISC license),
  in a preset or custom color.
- **Emoji**: one from the grid, or type or paste any emoji.
- **Image**: upload a PNG, SVG, ICO, JPEG, WebP, or GIF (150 KB maximum).

To go back to the detected icon, click **Use detected**.

## How it works

bb has no thread-row slot that accepts images, so an app overlay finds bb's row
anchors (`a[data-sidebar-thread-id]`) and puts the icon into each row through a
React portal. The project picker has no slot either, so the overlay does the same
for its button (`button[data-promptbox-project-control]`) and its menu items, and
hides bb's folder icon where it shows a project icon. If bb changes this markup, the
icons stop showing, but nothing else breaks.

## Develop

```sh
npm install --include=dev
bb plugin dev
```
