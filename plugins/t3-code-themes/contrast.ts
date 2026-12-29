import { DEFAULT_CONTRAST, type Canvas } from "./backdrops";

export type Appearance = "dark" | "light";
type Stops = readonly [low: number, middle: number, high: number];

// Contrast moves the secondary text tiers and borders along the ink→canvas mix
// the theme tokens are built from: [low, value in effect at 50, high] in % ink.
// The middles are the values bb and the theme apply at 50, so 49 and 51 sit
// next to them. The lows of the text tiers are the 4.5:1 floor on --sidebar.
// Dark border and input are white with alpha (the theme's own form), so they
// stay continuous on every surface, not only on the canvas.
const DARK_TEXT_FLOOR: Record<Canvas, number> = { "near-black": 54, "true-black": 61 };
export const TEXT_FLOOR = { dark: DARK_TEXT_FLOOR, light: 62 } as const;
export const TEXT_TOKENS = ["--muted-foreground", "--subtle-foreground", "--readback-foreground"] as const;

const DARK_ALPHA: Record<Canvas, { "--border": Stops; "--input": Stops }> = {
  "near-black": { "--border": [3, 6, 26], "--input": [4.5, 8, 43] },
  "true-black": { "--border": [4, 8, 26], "--input": [6, 11, 43] },
};

export function contrastStops(appearance: Appearance, canvas: Canvas) {
  if (appearance === "light") {
    const floor = TEXT_FLOOR.light;
    return {
      mix: {
        "--muted-foreground": [floor, 70, 92],
        "--subtle-foreground": [floor, 62, 84],
        "--readback-foreground": [floor, 64, 88],
        "--border": [7, 14, 32],
        "--border-hairline": [7, 14.7, 32],
        "--border-seam": [5, 9.5, 26],
        "--input": [18, 29.5, 50],
      } as Record<string, Stops>,
      alpha: {} as Record<string, Stops>,
    };
  }
  const floor = TEXT_FLOOR.dark[canvas];
  return {
    mix: {
      "--muted-foreground": [floor, 70, 92],
      "--subtle-foreground": [floor, Math.max(58, floor), 84],
      "--readback-foreground": [floor, 64, 88],
      "--border-hairline": [7, 21, 32],
      "--border-seam": [5, 11, 26],
    } as Record<string, Stops>,
    alpha: DARK_ALPHA[canvas] as Record<string, Stops>,
  };
}

export function contrastPercent([low, middle, high]: Stops, contrast: number): number {
  const k = (contrast - DEFAULT_CONTRAST) / DEFAULT_CONTRAST;
  return middle + (k > 0 ? high - middle : middle - low) * k;
}

function block(selector: string, appearance: Appearance, canvas: Canvas, contrast: number): string {
  const { mix, alpha } = contrastStops(appearance, canvas);
  const rules = [
    ...Object.entries(mix).map(
      ([token, stops]) =>
        `${token}: color-mix(in oklch, var(--ink) ${contrastPercent(stops, contrast).toFixed(1)}%, var(--canvas));`,
    ),
    ...Object.entries(alpha).map(
      ([token, stops]) => `${token}: rgb(255 255 255 / ${contrastPercent(stops, contrast).toFixed(1)}%);`,
    ),
  ];
  return `${selector} { ${rules.join(" ")} }`;
}

export function contrastCss(contrast: number, canvas: Canvas): string | null {
  if (contrast === DEFAULT_CONTRAST) return null;
  // :root:root outranks the theme's `:root, .light` / `.dark` selectors and the
  // canvas option's `html[data-t3-canvas].dark`.
  return [
    block("html:root:root.dark", "dark", canvas, contrast),
    block("html:root:root:not(.dark)", "light", canvas, contrast),
  ].join("\n");
}
