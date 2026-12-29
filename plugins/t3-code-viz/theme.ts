import { chartColors, defaultTheme, type HtmlTheme } from "./shared.js";

/** Page variable to bb variable, for the ones bb names differently. */
const RENAMED: Record<string, string> = {
  "--accent-surface": "--accent",
  "--accent-surface-foreground": "--accent-foreground",
  "--warning-foreground": "--warning-text",
  "--success-foreground": "--success",
  "--code-background": "--surface-recessed-solid",
  "--code-foreground": "--foreground",
};
const SAME_NAME = [
  "background", "foreground", "muted", "muted-foreground", "card", "popover", "popover-foreground",
  "secondary", "secondary-foreground", "border", "input", "ring", "primary", "primary-foreground",
  "destructive", "destructive-foreground", "warning", "success", "radius", "font-sans", "font-mono",
].map((name) => `--${name}`);

function isColorful(color: string): boolean {
  const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  if (!context) return false;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return Math.max(red!, green!, blue!) - Math.min(red!, green!, blue!) > 40;
}

export function hostTheme(): HtmlTheme {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const read = (name: string) => style.getPropertyValue(name).trim();
  const theme = defaultTheme(root.classList.contains("dark") ? "dark" : "light");
  const set = (name: string, value: string) => { if (value) theme.variables[name] = value; };
  for (const name of SAME_NAME) set(name, read(name));
  for (const [name, source] of Object.entries(RENAMED)) set(name, read(source));
  set("--card-foreground", read("--foreground"));
  // bb's --accent is a hover surface. Pages use --accent for the brand color, as in T3 Code.
  const primary = read("--primary");
  const brand = primary && isColorful(primary) ? primary : read("--timeline-accent");
  set("--accent", brand);
  set("--chart-1", brand);
  if (brand === primary) set("--accent-foreground", read("--primary-foreground"));
  chartColors(theme.appearance).forEach((color, index) => set(`--chart-${index + 2}`, color));
  return theme;
}

/** The frame has its own origin and cannot load bb's font files, so the loaded faces travel inside the page. */
async function readFontCss(): Promise<string> {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").split(",")[0]!.trim().replace(/["']/g, "");
  const unquote = (value: string) => value.replace(/["']/g, "");
  const loaded = new Set([...document.fonts].filter((face) => face.status === "loaded" && unquote(face.family) === family)
    .map((face) => `${face.style} ${face.unicodeRange}`.replace(/\s/g, "").toLowerCase()));
  if (loaded.size === 0) return "";
  const faces: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule) || unquote(rule.style.getPropertyValue("font-family")) !== family) continue;
      const range = rule.style.getPropertyValue("unicode-range") || "U+0-10FFFF";
      if (!loaded.has(`${rule.style.getPropertyValue("font-style") || "normal"} ${range}`.replace(/\s/g, "").toLowerCase())) continue;
      const source = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1];
      if (!source) continue;
      faces.push(fetch(new URL(source, sheet.href ?? location.href)).then((response) => response.blob()).then((blob) => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(rule.cssText.replace(/src:[^;]+;/, `src:url(${String(reader.result)});`));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      })));
    }
  }
  return (await Promise.all(faces)).join("");
}

let fontCss: Promise<string> | undefined;
export function hostFontCss(): Promise<string> {
  fontCss ??= Promise.race([
    readFontCss().catch(() => ""),
    new Promise<string>((resolve) => setTimeout(() => resolve(""), 1500)),
  ]);
  return fontCss;
}
