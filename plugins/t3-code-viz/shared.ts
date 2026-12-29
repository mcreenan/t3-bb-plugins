import { parse, parseFragment, serialize } from "parse5";

export type RenderPage = {
  html: string;
  title: string;
  height: number;
  heights?: readonly (readonly [number, number])[];
  ownColors?: boolean;
};

export type HtmlTheme = { appearance: "light" | "dark"; variables: Record<string, string> };

/** Colors bb has no token for. */
export function chartColors(appearance: "light" | "dark"): readonly string[] {
  return appearance === "dark"
    ? ["#2dd4bf", "#fbbf24", "#c084fc", "#fb7185", "#a3e635"]
    : ["#0d9488", "#d97706", "#9333ea", "#e11d48", "#65a30d"];
}

export function defaultTheme(appearance: "light" | "dark"): HtmlTheme {
  const dark = appearance === "dark";
  const foreground = dark ? "#f5f5f5" : "#27272a";
  const accent = dark ? "#4f7cff" : "#2f56d9";
  return { appearance, variables: {
    "--background": dark ? "#0a0a0a" : "#fcfcfc", "--foreground": foreground,
    "--muted": dark ? "#1c1c1c" : "#f4f4f5", "--muted-foreground": dark ? "#a3a3a3" : "#66666b",
    "--card": dark ? "#111111" : "#ffffff", "--card-foreground": foreground,
    "--popover": dark ? "#111111" : "#ffffff", "--popover-foreground": foreground,
    "--secondary": dark ? "#1c1c1c" : "#f4f4f5", "--secondary-foreground": foreground,
    "--border": dark ? "rgb(255 255 255 / 10%)" : "rgb(0 0 0 / 10%)",
    "--input": dark ? "rgb(255 255 255 / 12%)" : "rgb(0 0 0 / 12%)",
    "--ring": accent, "--primary": accent, "--primary-foreground": "#ffffff",
    "--accent": accent, "--accent-foreground": "#ffffff",
    "--accent-surface": dark ? "#1c1c1c" : "#f4f4f5", "--accent-surface-foreground": foreground,
    "--destructive": "#ef4444", "--destructive-foreground": "#ffffff",
    "--warning": "#f59e0b", "--warning-foreground": dark ? "#fbbf24" : "#b45309",
    "--success": "#10b981", "--success-foreground": dark ? "#34d399" : "#047857",
    "--info": "#3b82f6", "--info-foreground": dark ? "#60a5fa" : "#1d4ed8",
    "--code-background": dark ? "#1c1c1c" : "#f4f4f5", "--code-foreground": foreground,
    "--chart-1": accent,
    ...Object.fromEntries(chartColors(appearance).map((color, index) => [`--chart-${index + 2}`, color])),
    "--radius": "0.625rem",
    "--font-sans": '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    "--font-mono": '"SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
  } };
}

export const THEME_VARIABLES: ReadonlySet<string> = new Set(Object.keys(defaultTheme("dark").variables));

export const DEFAULT_HEIGHT = 480;
export const MIN_HEIGHT = 80;
// Only stops a page that grows with its frame.
export const MAX_HEIGHT = 20_000;
export const clampHeight = (height: number): number =>
  Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(height)));

/** The first guess, until the page reports its own height. */
export function frameHeight(page: Pick<RenderPage, "height" | "heights">, width: number): number {
  if (!page.heights?.length) return clampHeight(page.height);
  const nearest = page.heights.reduce((best, sample) =>
    Math.abs(sample[0] - width) < Math.abs(best[0] - width) ? sample : best);
  return clampHeight(nearest[1]);
}

/** Holds the taller height once a page that sizes itself from its frame starts to flip up and down. */
export function heightFollower(): (reported: number, now: number) => number {
  let previous: number | undefined;
  let direction = 0;
  let flips: number[] = [];
  let held: number | undefined;
  return (reported, now) => {
    if (held !== undefined) return held;
    const height = clampHeight(reported);
    const next = previous === undefined ? 0 : Math.sign(height - previous);
    if (next !== 0 && next === -direction) {
      flips = [...flips.filter((at) => now - at < 1000), now];
      if (flips.length >= 4) held = Math.max(height, previous ?? height);
    }
    if (next !== 0) direction = next;
    previous = height;
    return held ?? height;
  };
}

export function readFrameMessage(value: unknown):
  | { type: "t3-html/size"; width: number; height: number }
  | { type: "t3-html/link"; url: string }
  | { type: "t3-html/escape" }
  | undefined {
  if (!value || typeof value !== "object") return;
  const data = value as Record<string, unknown>;
  if (data.type === "t3-html/escape") return { type: data.type };
  if (data.type === "t3-html/size" && Number.isFinite(data.width) && Number.isFinite(data.height)) {
    return { type: data.type, width: data.width as number, height: clampHeight(data.height as number) };
  }
  if (data.type === "t3-html/link" && typeof data.url === "string" && data.url.length <= 8192) {
    try {
      const url = new URL(data.url);
      if (url.protocol === "https:" || url.protocol === "http:") return { type: data.type, url: url.href };
    } catch { /* Invalid links are inert. */ }
  }
}

export const BASE_CSS = `html{box-sizing:border-box;color:var(--foreground);font-family:var(--font-sans);font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;scrollbar-width:none}
html::-webkit-scrollbar{display:none}
*,::before,::after{box-sizing:border-box}
code,kbd,pre,samp{font-family:var(--font-mono)}
:where(:focus-visible){outline:2px solid var(--ring)}
:focus-visible{outline-width:2px!important;outline-offset:-2px!important}
@layer t3-html{
html{background:var(--background)!important;margin:0!important;padding:8px!important;border:0!important;height:auto!important;min-height:0!important;max-width:none!important}
body{background:none!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;height:auto!important;min-height:0!important;max-width:none!important;font-family:var(--font-sans)!important}
}`;

export const BOOTSTRAP = String.raw`(()=>{
  const root = document.documentElement;
  const send = (message) => parent.postMessage(message, '*');
  window.open = () => null;
  window.alert = () => {};
  window.confirm = () => false;
  window.prompt = () => null;

  const applyTheme = ({appearance, variables}) => {
    if (appearance !== 'light' && appearance !== 'dark') return;
    root.style.setProperty('color-scheme', appearance, 'important');
    root.classList.toggle('dark', appearance === 'dark');
    root.dataset.theme = appearance;
    for (const [name, value] of Object.entries(variables ?? {})) {
      if (/^--[a-z0-9-]+$/i.test(name) && typeof value === 'string') root.style.setProperty(name, value, 'important');
    }
  };
  applyTheme(settings.theme);
  addEventListener('message', (event) => {
    if (event.source === parent && event.data?.type === 't3-html/theme') applyTheme(event.data);
  });

  // The thread is the page's surface, so the wrapper around everything must not draw one.
  const flattenWrapper = () => {
    let element = document.body;
    for (let depth = 0; depth < 2; depth++) {
      const children = [...element.children].filter((child) => !/^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT)$/.test(child.tagName));
      const text = [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim());
      if (text || children.length !== 1 || !/^(DIV|MAIN|ARTICLE|SECTION)$/.test(children[0].tagName)) return;
      element = children[0];
      for (const [name, value] of [['background','none'],['border','0'],['border-radius','0'],['box-shadow','none'],['padding','0']]) {
        element.style.setProperty(name, value, 'important');
      }
    }
  };

  let lastWidth, lastHeight;
  const report = () => {
    const box = root.getBoundingClientRect().height;
    const width = innerWidth;
    // scrollHeight is rounded. Alone it can leave the frame a fraction short, and the frame then takes wheel events.
    const height = Math.ceil(root.scrollHeight > root.clientHeight ? Math.max(root.scrollHeight, box) : box);
    if (!width || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    send({type:'t3-html/size', width, height});
  };
  const observer = new ResizeObserver(report);
  observer.observe(root);
  addEventListener('DOMContentLoaded', () => {
    if (!settings.ownColors) flattenWrapper();
    observer.observe(document.body);
    report();
  }, {once:true});
  addEventListener('load', report);
  addEventListener('resize', () => { if (innerWidth !== lastWidth) report(); });

  // The native call also scrolls the thread, so a page call moves only the page's own scrollers.
  const nativeScrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (options) {
    const target = this.getBoundingClientRect();
    for (let node = this.parentElement; node && node !== document.body && node !== root; node = node.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(node).overflow)) continue;
      const box = node.getBoundingClientRect();
      const move = (start, end, low, high) => start < low ? start - low : end > high ? Math.min(end - high, start - low) : 0;
      node.scrollBy({top: move(target.top, target.bottom, box.top, box.bottom), left: move(target.left, target.right, box.left, box.right), behavior: options?.behavior ?? 'auto'});
      return;
    }
  };

  addEventListener('click', (event) => {
    const link = event.composedPath().find((node) => node instanceof Element && node.matches('a[href]'));
    if (!link) return;
    const href = link.getAttribute('href');
    event.preventDefault();
    if (!event.isTrusted) return;
    // srcdoc resolves "#id" against bb's address, so follow it here.
    if (href.startsWith('#')) {
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      if (target) nativeScrollIntoView.call(target, {block:'nearest'});
      return;
    }
    event.stopImmediatePropagation();
    if (!navigator.userActivation?.isActive || event.button !== 0) return;
    try { const url = new URL(href); if (/^https?:$/.test(url.protocol)) send({type:'t3-html/link',url:url.href}); } catch {}
  }, true);

  addEventListener('keydown', (event) => {
    if (event.isTrusted && event.key === 'Escape' && !event.isComposing && !event.repeat && !event.defaultPrevented && !document.querySelector(':modal')) send({type:'t3-html/escape'});
  });
})();`;

/**
 * Adds bb's theme, the enforced styles and the frame bridge, ahead of anything the page brings.
 * Parsing first keeps comments, raw text and templates from moving the insertion somewhere inert.
 */
export function composePage(html: string, theme: HtmlTheme, options: { ownColors?: boolean; fontCss?: string } = {}): string {
  const document = parse(html);
  const root = document.childNodes.find((node) => node.nodeName === "html");
  if (!root || !("childNodes" in root)) throw new Error("HTML document has no root.");
  const head = root.childNodes.find((node) => node.nodeName === "head");
  if (!head || !("childNodes" in head)) throw new Error("HTML document has no head.");
  const settings = JSON.stringify({ theme, ownColors: options.ownColors === true })
    .replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const fontCss = (options.fontCss ?? "").replace(/<\//g, "<\\/");
  const fragment = parseFragment(`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${fontCss}${BASE_CSS}</style><script>{const settings=${settings};${BOOTSTRAP}}</script>`);
  for (const node of fragment.childNodes) node.parentNode = head;
  head.childNodes.unshift(...fragment.childNodes);
  return serialize(document);
}
