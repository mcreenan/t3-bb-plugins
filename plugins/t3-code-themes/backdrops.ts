// `tone` is how bright the artwork is behind the header controls.
export const BACKDROPS = [
  { id: "nightly", name: "Nightly", tone: "dark", group: "t3", description: "T3 Code Nightly's starry violet sky." },
  { id: "blueprint", name: "Blueprint", tone: "dark", group: "t3", description: "T3 Code Dev's drafting grid." },
  { id: "eclipse", name: "Eclipse", tone: "dark", group: "dark", description: "A total solar eclipse: corona and diamond ring." },
  { id: "aurora", name: "Aurora", tone: "dark", group: "dark", description: "Northern lights over a polar night." },
  { id: "galaxy", name: "Galaxy", tone: "dark", group: "dark", description: "A tilted spiral galaxy among nebulae." },
  { id: "synthwave", name: "Synthwave", tone: "dark", group: "dark", description: "Retro sunset over a neon grid." },
  { id: "peaks", name: "Moonlit Peaks", tone: "dark", group: "dark", description: "Layered ridgelines under a full moon." },
  { id: "dunes", name: "Golden Dunes", tone: "dark", group: "dark", description: "Desert dunes at golden hour." },
  { id: "fireflies", name: "Fireflies", tone: "dark", group: "dark", description: "Fireflies over a summer meadow." },
  { id: "deep-sea", name: "Deep Sea", tone: "dark", group: "dark", description: "Light rays and bubbles in deep water." },
  { id: "snowfall", name: "Snowfall", tone: "dark", group: "dark", description: "Quiet snow over pines at blue hour." },
  { id: "rain", name: "Terminal Rain", tone: "dark", group: "dark", description: "Falling green glyphs." },
  { id: "orbit", name: "Orbit", tone: "dark", group: "dark", description: "A planet's edge and city lights from orbit." },
  { id: "skyline", name: "Neon Skyline", tone: "dark", group: "dark", description: "City towers and lit windows at dusk." },
  { id: "cloud-sea", name: "Cloud Sea", tone: "dark", group: "dark", description: "Sunrise over a sea of clouds." },
  { id: "meadow", name: "Meadow", tone: "light", group: "light", description: "Rolling green hills and wildflowers." },
  { id: "beach", name: "Beach Day", tone: "light", group: "light", description: "Turquoise water and warm sand." },
  { id: "sunrise", name: "Sunrise", tone: "light", group: "light", description: "Morning sun over soft lavender hills." },
  { id: "alpine", name: "Alpine", tone: "light", group: "light", description: "Snowy peaks above a pine line." },
  { id: "sakura", name: "Sakura", tone: "light", group: "light", description: "Cherry blossoms over soft rose hills." },
  { id: "ink", name: "Ink Mountains", tone: "light", group: "light", description: "Ink-wash ridges under a red sun." },
  { id: "none", name: "None", tone: "none", group: "none", description: "No artwork. The plain sidebar." },
] as const;

export type BackdropId = (typeof BACKDROPS)[number]["id"];

export const BACKDROP_IDS = BACKDROPS.map((backdrop) => backdrop.id) as [
  BackdropId,
  ...BackdropId[],
];

export const DEFAULT_BACKDROP: BackdropId = "nightly";

/** Removed backdrops and the look-alike a saved choice moves to. */
export const RETIRED_BACKDROPS: Record<string, BackdropId> = {
  sky: "meadow",
  lake: "peaks",
  lavender: "sunrise",
  terraces: "meadow",
};

/** The settings picker's sections, in order. */
export const BACKDROP_GROUPS = [
  { id: "t3", label: "From T3 Code" },
  { id: "dark", label: "Dark scenes" },
  { id: "light", label: "Light scenes", note: "Header controls switch to dark ink." },
  { id: "none", label: "No artwork" },
] as const;

/** Near black is the plugin's port of T3 Code; true black is T3 Code main. */
export const CANVASES = ["near-black", "true-black"] as const;
export type Canvas = (typeof CANVASES)[number];
export const DEFAULT_CANVAS: Canvas = "near-black";

/** Whether thread rows in the sidebar show their provider icon. */
export const DEFAULT_PROVIDER_ICON = true;

/** UI contrast, 0–100. 50 leaves the active theme as it is. */
export const DEFAULT_CONTRAST = 50;

/** Realtime channel the server publishes on after a preference changes. */
export const PREFS_CHANGED = "prefs-changed";
