# T3 Code Themes

T3 Code Themes skins bb with [T3 Code](https://github.com/pingdotgg/t3code)'s Nightly look.

- **Palette**: T3 Code's neutral-black canvas, zinc light mode, and indigo accent (`themes/t3code-nightly.css`).
- **Sidebar backdrop**: one of 21 scenes across the top of the navigation rail and thread list, continuing very faintly down both. Nightly and Blueprint are ports of T3 Code's `SidebarStageBackdrop`.
- **Rail and edge**: the same hairline separates the navigation rail from the thread list, fading out at its top and bottom, and the sidebar from the main content. In the framed macOS window the main content runs flush to the window edges, with no gray frame around it.

Install runs `bb theme set plugin:t3-code-themes:t3code-nightly`. The theme stays changeable in Settings → Appearance.

## Install

```sh
bb marketplace add git:github.com/mcreenan/t3-bb-plugins@main   # once
bb plugin install t3-code-themes@t3-bb-plugins
```

## Pick a backdrop

Settings → Installed plugins → T3 Code Themes shows a preview of each one. From the CLI:

```sh
bb t3-code-themes backdrop          # show the current one
bb t3-code-themes backdrop meadow   # change it
```

| id          | Look                                     |
| ----------- | ---------------------------------------- |
| `nightly`   | Starry violet sky (default)              |
| `blueprint` | T3 Code Dev's drafting grid              |
| `meadow`    | Rolling green hills and wildflowers      |
| `beach`     | Turquoise water and warm sand            |
| `sunrise`   | Morning sun over soft lavender hills     |
| `alpine`    | Snowy peaks above a pine line            |
| `aurora`    | Northern lights over a polar night       |
| `galaxy`    | Tilted spiral galaxy among nebulae       |
| `synthwave` | Striped sun over a neon grid             |
| `peaks`     | Ridgelines under a full moon             |
| `dunes`     | Desert dunes at golden hour              |
| `fireflies` | Fireflies over a summer meadow           |
| `deep-sea`  | Light rays and bubbles in deep water     |
| `snowfall`  | Quiet snow over pines at blue hour       |
| `sakura`    | Cherry blossoms over soft rose hills     |
| `rain`      | Falling green terminal glyphs            |
| `eclipse`   | Total solar eclipse: corona and diamond ring |
| `orbit`     | A planet's edge and city lights from orbit |
| `skyline`   | City towers and lit windows at dusk      |
| `cloud-sea` | Sunrise over a sea of clouds             |
| `ink`       | Ink-wash ridges under a red sun          |
| `none`      | No artwork                               |

## Contrast

Settings → Installed plugins → T3 Code Themes has a contrast slider (0–100). It moves secondary text and borders closer to or further from the main text color. 50 is the theme as designed. Every step keeps text at 4.5:1 or more on the sidebar.

```sh
bb t3-code-themes contrast       # show the current value
bb t3-code-themes contrast 75    # change it
```

## Canvas

T3 Code main moved to a true-black canvas with stronger borders and smaller corners. Settings → Installed plugins → T3 Code Themes lets you choose:

- **Near black** (default): `#0a0a0a`, 6% borders, 10px corners. The plugin's port of T3 Code.
- **True black**: `#000`, 8% borders, 8px corners. T3 Code main.

```sh
bb t3-code-themes canvas              # show the current one
bb t3-code-themes canvas true-black   # change it
```

## Thread provider icons

Settings → Installed plugins → T3 Code Themes has a **Show provider icon** switch. Turn it off to hide the agent provider's icon at the start of each thread row in the sidebar.

```sh
bb t3-code-themes provider-icon       # show on/off
bb t3-code-themes provider-icon off   # hide the icons
```

## Develop

```sh
npm install --include=dev
bb plugin dev
```
