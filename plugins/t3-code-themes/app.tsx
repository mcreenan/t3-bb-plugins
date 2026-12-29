import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  definePluginApp,
  useRealtime,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import type { rpcContract } from "./server";
import {
  BACKDROP_GROUPS,
  BACKDROPS,
  DEFAULT_BACKDROP,
  DEFAULT_CANVAS,
  DEFAULT_CONTRAST,
  DEFAULT_PROVIDER_ICON,
  PREFS_CHANGED,
  type BackdropId,
  type Canvas,
} from "./backdrops";
import { BackdropArt, trailBackground } from "./art";
import { contrastCss, TEXT_FLOOR } from "./contrast";
import { cn } from "@/lib/utils";

const SIDEBAR_SELECTOR = '[data-sidebar="sidebar"]';
const BACKDROP_HEIGHT = 80;

interface Prefs {
  backdrop: BackdropId;
  contrast: number;
  providerIcon: boolean;
  canvas: Canvas;
}

function usePrefs(): Prefs {
  const rpc = useRpc<typeof rpcContract>();
  const [prefs, setPrefs] = useState<Prefs>({
    backdrop: DEFAULT_BACKDROP,
    contrast: DEFAULT_CONTRAST,
    providerIcon: DEFAULT_PROVIDER_ICON,
    canvas: DEFAULT_CANVAS,
  });
  const refetch = useCallback(() => {
    rpc.call("prefs_get").then(setPrefs, () => {});
  }, [rpc]);
  useEffect(refetch, [refetch]);
  useRealtime(PREFS_CHANGED, refetch);
  return prefs;
}

function saveFailed(what: string) {
  return (cause: unknown) => {
    toast.error(`Unable to save ${what}. Try again.`, {
      description: cause instanceof Error ? cause.message : String(cause),
    });
  };
}

function ContrastStyle() {
  const { contrast, canvas } = usePrefs();
  const css = contrastCss(contrast, canvas);
  return css === null ? null : <style>{css}</style>;
}

// T3 Code main's canvas. --sidebar, --card and --popover stay as they are,
// as upstream. True black darkens the text mixes, so subtle text moves up to
// the 4.5:1 floor.
const TRUE_BLACK_CSS = `
html[data-t3-canvas="true-black"] {
  --radius: 0.5rem;
}
html[data-t3-canvas="true-black"].dark {
  --canvas: #000;
  --border: rgb(255 255 255 / 8%);
  --input: rgb(255 255 255 / 11%);
  --subtle-foreground: color-mix(in oklch, var(--ink) ${TEXT_FLOOR.dark["true-black"]}%, var(--canvas));
}
`;

function CanvasStyle() {
  const { canvas } = usePrefs();
  useEffect(() => {
    if (canvas !== "true-black") return;
    const root = document.documentElement;
    root.dataset.t3Canvas = canvas;
    return () => {
      delete root.dataset.t3Canvas;
    };
  }, [canvas]);
  return canvas === "true-black" ? <style>{TRUE_BLACK_CSS}</style> : null;
}

// The builtin thread list marks each row's provider icon with this attribute.
const HIDE_PROVIDER_ICON_CSS = "[data-sidebar-thread-provider] { display: none; }";

function ProviderIconStyle() {
  return usePrefs().providerIcon ? null : <style>{HIDE_PROVIDER_ICON_CSS}</style>;
}

function backdropOf(id: BackdropId) {
  return BACKDROPS.find((backdrop) => backdrop.id === id) ?? BACKDROPS[BACKDROPS.length - 1];
}

// Keeps the header controls at 4.5:1 or more on every backdrop.
const SCRIM = {
  dark: "linear-gradient(to bottom, rgb(0 0 0 / .3), rgb(0 0 0 / .3) 70%, transparent)",
  light: "linear-gradient(to bottom, rgb(255 255 255 / .3), rgb(255 255 255 / .3) 70%, transparent)",
};

// Same mask T3 Code uses: solid through the titlebar, fading into the sidebar.
const FADE_MASK = "linear-gradient(to bottom, black 0%, black 55%, transparent 92%)";

function Trail({ id }: { id: Exclude<BackdropId, "none"> }) {
  return (
    <div
      aria-hidden
      data-t3-backdrop-trail=""
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        userSelect: "none",
        backgroundImage: trailBackground(id),
      }}
    />
  );
}

function Backdrop({ id, tone }: { id: Exclude<BackdropId, "none">; tone: "dark" | "light" }) {
  return (
    <div
      aria-hidden
      data-t3-backdrop-layer=""
      style={{
        position: "absolute",
        insetInline: 0,
        top: 0,
        height: `calc(${BACKDROP_HEIGHT}px + var(--bb-window-frame-top, 0px))`,
        overflow: "hidden",
        pointerEvents: "none",
        userSelect: "none",
        maskImage: FADE_MASK,
        WebkitMaskImage: FADE_MASK,
      }}
    >
      <BackdropArt id={id} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: SCRIM[tone] }} />
    </div>
  );
}

// The line between the sidebar and the rest of the window, the same hairline
// as the rail's border.
function Edge() {
  return (
    <div
      aria-hidden
      data-t3-backdrop-edge=""
      style={{
        position: "absolute",
        insetBlock: 0,
        right: 0,
        width: 1,
        pointerEvents: "none",
        backgroundColor: "var(--t3-hairline)",
      }}
    />
  );
}

// bb's own titlebar controls sit on the artwork; give them the "control on
// imagery" treatment T3 Code uses there, white on dark art and ink on light.
const HEADER_CSS = `
html[data-t3-backdrop-tone="dark"] div:has(> [data-sidebar-header-slot]) :is(button, a) {
  color: #fff;
}
html[data-t3-backdrop-tone="dark"] div:has(> [data-sidebar-header-slot]) :is(button, a):hover {
  color: #fff;
  background-color: rgb(255 255 255 / 0.12);
}
html[data-t3-backdrop-tone="light"] div:has(> [data-sidebar-header-slot]) :is(button, a) {
  color: rgb(15 23 42);
}
html[data-t3-backdrop-tone="light"] div:has(> [data-sidebar-header-slot]) :is(button, a):hover {
  color: rgb(15 23 42);
  background-color: rgb(255 255 255 / 0.35);
}
`;

// bb paints an opaque --sidebar over the trail in several places: the
// SidebarContent, its sticky section labels and rows, and the "shield"
// pseudo-elements around them that hide rows scrolling past. Clear them all;
// the sticky parts blur whatever scrolls under them instead, which leaves the
// smooth trail unchanged.
const STICKY = `${SIDEBAR_SELECTOR} [data-sidebar-sticky-stack]`;
const EXTENDED_CSS = `
${SIDEBAR_SELECTOR} [data-sidebar="content"],
${SIDEBAR_SELECTOR} [data-sidebar-sticky-tier],
${STICKY}::before,
${STICKY} [data-sidebar-sticky-tier]::before,
${STICKY} [data-sidebar-sticky-tier]::after {
  background-color: transparent;
}
${SIDEBAR_SELECTOR} [data-sidebar-sticky-tier],
${STICKY}::before,
${STICKY} [data-sidebar-sticky-tier]::before,
${STICKY} [data-sidebar-sticky-tier]::after {
  backdrop-filter: blur(16px);
}
${SIDEBAR_SELECTOR} {
  --sidebar-accent: color-mix(in oklch, var(--sidebar-foreground) 9%, transparent);
}
${SIDEBAR_SELECTOR} [data-overflow-fade-tone="sidebar"] {
  display: none;
}
${STICKY} [data-sidebar-sticky-tier].bb-sidebar-selected-row {
  background-image: linear-gradient(var(--state-active), var(--state-active));
}
`;

// The navigation rail sits on the backdrop like the thread list does, with
// only the Edge's hairline between them. The line fades out at the top and
// bottom. bb paints the rail with bg-surface-recessed when the window is not
// framed; this replaces it. The hairline follows the app's appearance, not
// the backdrop's tone.
const RAIL_FADE = "6rem";
const RAIL_CSS = `
html[data-t3-backdrop-tone] {
  --t3-hairline: rgb(0 0 0 / 0.07);
}
html.dark[data-t3-backdrop-tone] {
  --t3-hairline: rgb(255 255 255 / 0.07);
}
${SIDEBAR_SELECTOR} [data-testid="app-nav-rail"] {
  background: linear-gradient(
      transparent,
      var(--t3-hairline) ${RAIL_FADE},
      var(--t3-hairline) calc(100% - ${RAIL_FADE}),
      transparent
    )
    right / 1px 100% no-repeat;
}
`;

// In the framed macOS window, bb draws the thread list and the main content as
// one card on a gray window frame. Make the main side flush instead: the frame
// right of the sidebar takes the main content's color, and the card loses its
// lip, corners and border, so the sidebar's Edge line is the only separator.
// Without the lip the main side reaches the window edges.
// The sidebar keeps the frame's own color under the backdrop, and the list's
// part of the card is cleared so the backdrop shows through.
const FRAME_CSS = `
[data-framed] {
  --bb-window-frame-lip: 0px;
  background-color: var(--background);
  background-image: none;
}
[data-framed] > [data-t3-backdrop-stage] {
  background-color: var(--sidebar);
  background-image: linear-gradient(var(--surface-recessed), var(--surface-recessed));
}
[data-framed] [data-sidebar="collapsible-body"] {
  background-color: transparent;
  border-color: transparent;
}
[data-framed] [data-sidebar="inset"] {
  border-width: 0;
  border-radius: 0;
}
[data-sidebar="panel"] {
  border-right-color: transparent;
}
`;

// A collapsed sidebar leaves only the rail, on the same backdrop, with no
// divider: neither the rail's own nor the Edge.
const COLLAPSED = `html:has(div.group.peer[data-side="left"][data-state="collapsed"])`;
const COLLAPSED_CSS = `
${COLLAPSED} [data-testid="app-nav-rail"] {
  background: none;
}
${COLLAPSED} [data-t3-backdrop-edge] {
  display: none;
}
`;

// In the framed window the backdrop goes on the frame, from the top of the
// window, as wide as the sidebar panel. Otherwise it fills the sidebar.
function Stage({ host, panel, children }: { host: HTMLElement; panel: HTMLElement | null; children: ReactNode }) {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    if (!panel) return;
    const measure = () => setWidth(panel.getBoundingClientRect().right - host.getBoundingClientRect().left);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    observer.observe(host);
    return () => observer.disconnect();
  }, [host, panel]);
  return (
    <div
      aria-hidden
      data-t3-backdrop-stage=""
      style={{
        position: "absolute",
        insetBlock: 0,
        left: 0,
        width: width === null ? "100%" : width,
        zIndex: -1,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {children}
    </div>
  );
}

interface Host {
  host: HTMLElement;
  panel: HTMLElement | null;
}

function useHosts(): Host[] {
  const [hosts, setHosts] = useState<Host[]>([]);
  useEffect(() => {
    const sync = () => {
      const next = Array.from(document.querySelectorAll<HTMLElement>(SIDEBAR_SELECTOR)).map((el) => {
        const framed = el.closest<HTMLElement>("[data-framed]");
        return { host: framed ?? el, panel: framed ? el.closest<HTMLElement>('[data-sidebar="panel"]') : null };
      });
      setHosts((current) =>
        current.length === next.length &&
        current.every((h, index) => h.host === next[index].host && h.panel === next[index].panel)
          ? current
          : next,
      );
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return hosts;
}

function SidebarBackdrops() {
  const { backdrop } = usePrefs();
  const hosts = useHosts();

  useEffect(() => {
    if (backdrop === "none") return;
    const root = document.documentElement;
    root.dataset.t3Backdrop = backdrop;
    root.dataset.t3BackdropTone = backdropOf(backdrop).tone;
    return () => {
      delete root.dataset.t3Backdrop;
      delete root.dataset.t3BackdropTone;
    };
  }, [backdrop]);

  // The stage sits at z-index -1 inside an isolated host, so it paints over
  // the host's surface but under every row and control.
  useEffect(() => {
    if (backdrop === "none") return;
    const previous = hosts.map(({ host: el }) => [el, el.style.position, el.style.isolation] as const);
    for (const { host: el } of hosts) {
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      el.style.isolation = "isolate";
    }
    return () => {
      for (const [el, position, isolation] of previous) {
        el.style.position = position;
        el.style.isolation = isolation;
      }
    };
  }, [backdrop, hosts]);

  if (backdrop === "none") return null;
  const { tone } = backdropOf(backdrop);
  return (
    <>
      <style>{HEADER_CSS}</style>
      <style>{EXTENDED_CSS}</style>
      <style>{RAIL_CSS}</style>
      <style>{FRAME_CSS}</style>
      <style>{COLLAPSED_CSS}</style>
      {hosts.map(({ host, panel }, index) =>
        createPortal(
          <Stage host={host} panel={panel}>
            <Trail id={backdrop} />
            <Backdrop id={backdrop} tone={tone === "light" ? "light" : "dark"} />
            <Edge />
          </Stage>,
          host,
          `t3-${index}`,
        ),
      )}
    </>
  );
}

function ContrastSlider() {
  const rpc = useRpc<typeof rpcContract>();
  const saved = usePrefs().contrast;
  const [value, setValue] = useState(saved);
  useEffect(() => setValue(saved), [saved]);

  // Save while dragging (debounced) so the app restyles live.
  useEffect(() => {
    if (value === saved) return;
    const timer = setTimeout(() => {
      rpc.call("contrast_set", { contrast: value }).catch(saveFailed("the contrast"));
    }, 120);
    return () => clearTimeout(timer);
  }, [rpc, value, saved]);

  return (
    <div className="flex items-center gap-3 pb-6">
      <span className="text-xs text-muted-foreground">Low</span>
      <div className="relative min-w-0 flex-1">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          aria-label="Contrast"
          onChange={(event) => setValue(Number(event.target.value))}
          className="block h-1.5 w-full cursor-pointer accent-primary"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-full mt-1.5 flex -translate-x-1/2 flex-col items-center gap-0.5"
        >
          <span className="h-1.5 w-px bg-muted-foreground" />
          <span className="whitespace-nowrap text-[11px] text-muted-foreground">Theme default (50)</span>
        </div>
      </div>
      <span className="text-xs text-muted-foreground">High</span>
      <span className="w-8 text-right font-mono text-xs tabular-nums text-foreground">{value}</span>
      <button
        type="button"
        disabled={value === DEFAULT_CONTRAST}
        onClick={() => setValue(DEFAULT_CONTRAST)}
        className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
      >
        Reset
      </button>
    </div>
  );
}

function ProviderIconToggle() {
  const rpc = useRpc<typeof rpcContract>();
  const saved = usePrefs().providerIcon;
  const [on, setOn] = useState(saved);
  useEffect(() => setOn(saved), [saved]);

  const toggle = () => {
    setOn(!on);
    rpc.call("provider_icon_set", { providerIcon: !on }).catch((cause: unknown) => {
      setOn(saved);
      saveFailed("the provider icon setting")(cause);
    });
  };

  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block text-sm font-medium text-foreground">Show provider icon</span>
        <span className="block text-xs text-muted-foreground">
          Shows the agent provider's icon at the start of each thread row.
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={toggle}
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full transition-colors",
          on ? "bg-primary" : "bg-input",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform",
            on && "translate-x-4",
          )}
        />
      </button>
    </label>
  );
}

const CANVAS_OPTIONS = [
  { id: "near-black", label: "Near black", detail: "#0a0a0a · 6% borders · 10px corners" },
  { id: "true-black", label: "True black", detail: "#000 · 8% borders · 8px corners · T3 Code main" },
] as const;

// Native radios, visually hidden, so the browser gives one tab stop and arrow
// keys; the label shows the focus ring.
const FOCUS_RING =
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

function CanvasPicker() {
  const rpc = useRpc<typeof rpcContract>();
  const saved = usePrefs().canvas;
  const [selected, setSelected] = useState<Canvas>(saved);
  useEffect(() => setSelected(saved), [saved]);

  const pick = (canvas: Canvas) => {
    setSelected(canvas);
    rpc.call("canvas_set", { canvas }).catch((cause: unknown) => {
      setSelected(saved);
      saveFailed("the canvas setting")(cause);
    });
  };

  return (
    <div role="radiogroup" aria-label="Canvas" className="grid grid-cols-2 gap-1 rounded-lg border border-border p-1">
      {CANVAS_OPTIONS.map((option) => (
        <label
          key={option.id}
          className={cn(
            "cursor-pointer rounded-md px-3 py-2 transition-colors",
            FOCUS_RING,
            option.id === selected ? "bg-accent" : "hover:bg-accent/50",
          )}
        >
          <input
            type="radio"
            name="t3-canvas"
            value={option.id}
            checked={option.id === selected}
            onChange={() => pick(option.id)}
            className="sr-only"
          />
          <span className="block text-sm font-medium text-foreground">{option.label}</span>
          <span className="block text-xs text-muted-foreground">{option.detail}</span>
        </label>
      ))}
    </div>
  );
}

function CheckBadge() {
  return (
    <span
      aria-hidden
      className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
    >
      <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
    </span>
  );
}

function BackdropPicker() {
  const rpc = useRpc<typeof rpcContract>();
  const saved = usePrefs().backdrop;
  const [selected, setSelected] = useState<BackdropId>(saved);
  useEffect(() => setSelected(saved), [saved]);

  const pick = (backdrop: BackdropId) => {
    setSelected(backdrop);
    rpc.call("backdrop_set", { backdrop }).catch((cause: unknown) => {
      setSelected(saved);
      saveFailed("the backdrop")(cause);
    });
  };

  return (
    <div role="radiogroup" aria-label="Sidebar backdrop" className="space-y-5">
      {BACKDROP_GROUPS.map((group) => {
        const backdrops = BACKDROPS.filter((backdrop) => backdrop.group === group.id);
        return (
          <section key={group.id}>
            <h4 className="mb-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{group.label}</span>
              <span className="ml-1.5 tabular-nums">{backdrops.length}</span>
              {"note" in group ? <span> · {group.note}</span> : null}
            </h4>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {backdrops.map((backdrop) => {
                const isSelected = backdrop.id === selected;
                return (
                  <label
                    key={backdrop.id}
                    className={cn(
                      "cursor-pointer overflow-hidden rounded-lg border bg-card text-left transition-colors",
                      FOCUS_RING,
                      isSelected
                        ? "border-primary shadow-[0_0_0_1px_var(--primary)]"
                        : "border-border hover:border-muted-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name="backdrop"
                      value={backdrop.id}
                      checked={isSelected}
                      onChange={() => pick(backdrop.id)}
                      className="sr-only"
                    />
                    <div className="relative h-14 overflow-hidden bg-muted">
                      {backdrop.id === "none" ? null : <BackdropArt id={backdrop.id} />}
                      {isSelected ? <CheckBadge /> : null}
                    </div>
                    <div className="px-3 py-2">
                      <div className="text-sm font-medium text-foreground">{backdrop.name}</div>
                      <div className="line-clamp-2 text-pretty text-xs text-muted-foreground">
                        {backdrop.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "sidebar-backdrop", component: SidebarBackdrops });
  app.slots.experimental_appOverlay({ id: "contrast", component: ContrastStyle });
  app.slots.experimental_appOverlay({ id: "canvas", component: CanvasStyle });
  app.slots.experimental_appOverlay({ id: "provider-icon", component: ProviderIconStyle });
  app.slots.settingsSection({
    id: "provider-icon",
    title: "Thread provider icons",
    description: "The agent provider's icon at the start of each thread row.",
    component: ProviderIconToggle,
  });
  app.slots.settingsSection({
    id: "contrast",
    title: "Contrast",
    description:
      "How strongly secondary text and borders stand out from the background. Every step keeps text at 4.5:1 or more.",
    component: ContrastSlider,
  });
  app.slots.settingsSection({
    id: "canvas",
    title: "Canvas",
    description: "T3 Code main moved to a true-black canvas with stronger borders and smaller corners.",
    component: CanvasPicker,
  });
  app.slots.settingsSection({
    id: "backdrop",
    title: "Sidebar backdrop",
    description: "Artwork behind the navigation rail and thread list. Use the arrow keys to move between backdrops.",
    component: BackdropPicker,
  });
});
