// The thread card layout: which element shows on which line, in what order, in which form.
// Modeled on T3 Code's sidebar row layout (packages/client-runtime/src/threadRowLayout.ts).
import { z } from "zod";

export const ELEMENTS = [
  { id: "title", label: "Thread title", forms: ["truncate", "wrap"] },
  { id: "projectIcon", label: "Project icon", forms: [] },
  { id: "projectName", label: "Project name", forms: [] },
  { id: "environment", label: "Environment", forms: ["wide", "compact"] },
  { id: "branch", label: "Branch and worktree", forms: ["wide", "compact"] },
  { id: "terminals", label: "Running terminals", forms: [] },
  { id: "pullRequest", label: "Pull request", forms: [] },
  { id: "agents", label: "Provider", forms: [] },
  { id: "subagents", label: "Running subagents", forms: [] },
  { id: "time", label: "Time and status", forms: [] },
  { id: "spacer", label: "Spacer", forms: [] },
] as const;

export type ElementId = (typeof ELEMENTS)[number]["id"];
export const ELEMENT_IDS = ELEMENTS.map((element) => element.id) as ElementId[];
export const LINES = ["top", "middle", "bottom", "hidden"] as const;
export type Line = (typeof LINES)[number];
export type ShownLine = Exclude<Line, "hidden">;

export interface Item {
  id: ElementId;
  form: string | null;
}

export interface Layout {
  top: Item[];
  middle: Item[];
  bottom: Item[];
  hidden: Item[];
  /** Lines that keep their height when empty, so every card is the same height. */
  keep: ShownLine[];
}

/** The stored shape: each item as "id" or "id:form". */
export const storedLayoutSchema = z.object({
  top: z.array(z.string().max(40)).max(40),
  middle: z.array(z.string().max(40)).max(40),
  bottom: z.array(z.string().max(40)).max(40),
  hidden: z.array(z.string().max(40)).max(40),
  keep: z.array(z.enum(["top", "middle", "bottom"])).max(3),
});
export type StoredLayout = z.infer<typeof storedLayoutSchema>;

export const DEFAULT_STORED: StoredLayout = {
  top: ["projectIcon", "projectName", "spacer", "time"],
  middle: ["title:truncate"],
  bottom: ["branch:wide", "spacer", "terminals", "subagents", "pullRequest", "agents"],
  hidden: ["environment:wide"],
  keep: [],
};

function elementOf(id: string) {
  return ELEMENTS.find((element) => element.id === id);
}

export function defaultForm(id: ElementId): string | null {
  return elementOf(id)?.forms[0] ?? null;
}

function parseItem(raw: string): Item | null {
  const [id, form] = raw.split(":", 2);
  const element = elementOf(id ?? "");
  if (element === undefined) return null;
  const forms: readonly string[] = element.forms;
  if (forms.length === 0) return { id: element.id, form: null };
  return { id: element.id, form: form !== undefined && forms.includes(form) ? form : forms[0]! };
}

/**
 * Turn any stored value into a valid layout: unknown ids drop, each element except the spacer shows once,
 * missing elements go to hidden, and the title never hides.
 */
export function parseLayout(stored: unknown): Layout {
  const parsed = storedLayoutSchema.safeParse(stored);
  const source = parsed.success ? parsed.data : DEFAULT_STORED;
  const seen = new Set<ElementId>();
  const layout: Layout = { top: [], middle: [], bottom: [], hidden: [], keep: [...new Set(source.keep)] };
  for (const line of LINES) {
    for (const raw of source[line]) {
      const item = parseItem(raw);
      if (item === null) continue;
      if (item.id !== "spacer") {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
      }
      if (line === "hidden" && item.id === "spacer") continue;
      layout[line].push(item);
    }
  }
  for (const id of ELEMENT_IDS) {
    if (id !== "spacer" && !seen.has(id)) layout.hidden.push({ id, form: defaultForm(id) });
  }
  const hiddenTitle = layout.hidden.findIndex((item) => item.id === "title");
  if (hiddenTitle >= 0) layout.middle.unshift(...layout.hidden.splice(hiddenTitle, 1));
  return layout;
}

export function serializeLayout(layout: Layout): StoredLayout {
  const encode = (items: Item[]) => items.map((item) => (item.form === null ? item.id : `${item.id}:${item.form}`));
  return {
    top: encode(layout.top),
    middle: encode(layout.middle),
    bottom: encode(layout.bottom),
    hidden: encode(layout.hidden),
    keep: [...layout.keep],
  };
}

export function isDefaultLayout(layout: Layout): boolean {
  return JSON.stringify(serializeLayout(layout)) === JSON.stringify(serializeLayout(parseLayout(DEFAULT_STORED)));
}

/**
 * Move the item at `from` to `to`. `to.index` is the insertion index in the target line as it is before the move.
 * A title dropped on hidden and a spacer dropped on hidden are refused (a spacer leaving the card is removed instead).
 */
export function moveItem(
  layout: Layout,
  from: { line: Line; index: number },
  to: { line: Line; index: number },
): Layout {
  const item = layout[from.line][from.index];
  if (item === undefined) return layout;
  if (to.line === "hidden" && item.id === "title") return layout;
  const next: Layout = {
    top: [...layout.top],
    middle: [...layout.middle],
    bottom: [...layout.bottom],
    hidden: [...layout.hidden],
    keep: [...layout.keep],
  };
  next[from.line].splice(from.index, 1);
  if (to.line === "hidden" && item.id === "spacer") return next;
  let index = to.index;
  if (from.line === to.line && from.index < index) index -= 1;
  index = Math.max(0, Math.min(index, next[to.line].length));
  next[to.line].splice(index, 0, item);
  return next;
}

export function setForm(layout: Layout, line: Line, index: number, form: string): Layout {
  const item = layout[line][index];
  const forms: readonly string[] = elementOf(item?.id ?? "")?.forms ?? [];
  if (item === undefined || !forms.includes(form)) return layout;
  const next = { ...layout, [line]: [...layout[line]] } as Layout;
  next[line][index] = { ...item, form };
  return next;
}

export function addSpacer(layout: Layout, line: ShownLine): Layout {
  return { ...layout, [line]: [...layout[line], { id: "spacer", form: null }] };
}

export function toggleKeep(layout: Layout, line: ShownLine): Layout {
  const keep = layout.keep.includes(line) ? layout.keep.filter((kept) => kept !== line) : [...layout.keep, line];
  return { ...layout, keep };
}

export function labelOf(id: ElementId): string {
  return elementOf(id)?.label ?? id;
}

export function formsOf(id: ElementId): readonly string[] {
  return elementOf(id)?.forms ?? [];
}
