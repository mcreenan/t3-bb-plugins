// The thread card editor: drag elements between the Top, Middle, Bottom and Hidden lanes, pick each
// element's form, and watch a live preview, like T3 Code's "Sidebar thread rows" dialog.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, GripVertical, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ThreadCard, type CardData } from "./card";
import { useLayout, useNow } from "./data";
import { useCards } from "./list";
import {
  DEFAULT_STORED,
  LINES,
  addSpacer,
  formsOf,
  labelOf,
  moveItem,
  parseLayout,
  setForm,
  toggleKeep,
  type Item,
  type Layout,
  type Line,
  type ShownLine,
} from "./src/layout";

// Open state, shared so the command palette, settings and the list can open one editor.
let editorOpen = false;
const listeners = new Set<() => void>();
export function openCardEditor(open = true) {
  editorOpen = open;
  listeners.forEach((listener) => listener());
}
function useEditorOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => editorOpen,
  );
}

const LINE_LABELS: Record<Line, string> = { top: "Top", middle: "Middle", bottom: "Bottom", hidden: "Hidden" };
const FORM_LABELS: Record<string, string> = { wide: "Wide", compact: "Compact", truncate: "One line", wrap: "Wrap" };

interface Spot {
  line: Line;
  index: number;
}

function Chip({
  item,
  line,
  index,
  dragging,
  onDragStart,
  onDragEnd,
  onForm,
  onRemove,
  onKey,
  chipRef,
}: {
  item: Item;
  line: Line;
  index: number;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onForm: (form: string) => void;
  onRemove: (() => void) | null;
  onKey: (event: KeyboardEvent) => void;
  chipRef: (element: HTMLElement | null) => void;
}) {
  const forms = formsOf(item.id);
  return (
    <div
      data-chip=""
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", `${line}:${index}`);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "flex h-7 shrink-0 cursor-grab items-center gap-1 rounded-md border border-border bg-card pl-1 pr-1.5 text-xs text-foreground shadow-xs active:cursor-grabbing",
        item.id === "spacer" && "border-dashed text-muted-foreground",
        dragging && "opacity-40",
      )}
    >
      <button
        ref={chipRef}
        type="button"
        onKeyDown={onKey}
        aria-label={`${labelOf(item.id)}, ${LINE_LABELS[line]} line, position ${index + 1}. Arrow keys move it.`}
        className="flex items-center gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <GripVertical className="size-3.5 text-muted-foreground" aria-hidden />
        {labelOf(item.id)}
      </button>
      {forms.length > 0 && item.form !== null && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="flex items-center gap-0.5 rounded px-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground">
              {FORM_LABELS[item.form] ?? item.form}
              <ChevronDown className="size-3" aria-hidden />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content sideOffset={4} className="z-[100] min-w-28 rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-md">
              <DropdownMenu.RadioGroup value={item.form} onValueChange={onForm}>
                {forms.map((form) => (
                  <DropdownMenu.RadioItem
                    key={form}
                    value={form}
                    className="cursor-default rounded px-2 py-1 outline-none data-[highlighted]:bg-foreground/10 data-[state=checked]:font-medium"
                  >
                    {FORM_LABELS[form] ?? form}
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
      {onRemove !== null && (
        <button type="button" onClick={onRemove} aria-label="Remove spacer" className="rounded text-muted-foreground hover:text-foreground">
          <X className="size-3" aria-hidden />
        </button>
      )}
    </div>
  );
}

function InsertMark() {
  return <span aria-hidden className="-mx-[4px] h-5 w-0.5 shrink-0 rounded-full bg-primary" />;
}

function Lanes({ layout, onChange }: { layout: Layout; onChange: (layout: Layout) => void }) {
  const [dragFrom, setDragFrom] = useState<Spot | null>(null);
  const [dropAt, setDropAt] = useState<Spot | null>(null);
  const [announce, setAnnounce] = useState("");
  const chips = useRef(new Map<string, HTMLElement>());
  const [focusSpot, setFocusSpot] = useState<Spot | null>(null);

  useLayoutEffect(() => {
    if (focusSpot === null) return;
    chips.current.get(`${focusSpot.line}:${focusSpot.index}`)?.focus();
    setFocusSpot(null);
  }, [focusSpot]);

  const move = (from: Spot, to: Spot) => {
    const item = layout[from.line][from.index];
    const next = moveItem(layout, from, to);
    if (next === layout || item === undefined) return;
    onChange(next);
    const landed = next[to.line].indexOf(item);
    if (landed >= 0) {
      setFocusSpot({ line: to.line, index: landed });
      setAnnounce(`${labelOf(item.id)} moved to ${LINE_LABELS[to.line]}, position ${landed + 1}.`);
    } else {
      setAnnounce(`${labelOf(item.id)} removed.`);
    }
  };

  const onKey = (spot: Spot) => (event: KeyboardEvent) => {
    const lineIndex = LINES.indexOf(spot.line);
    let to: Spot | null = null;
    if (event.key === "ArrowLeft" && spot.index > 0) to = { line: spot.line, index: spot.index - 1 };
    if (event.key === "ArrowRight" && spot.index < layout[spot.line].length - 1) to = { line: spot.line, index: spot.index + 2 };
    if (event.key === "ArrowUp" && lineIndex > 0) to = { line: LINES[lineIndex - 1]!, index: Math.min(spot.index, layout[LINES[lineIndex - 1]!].length) };
    if (event.key === "ArrowDown" && lineIndex < LINES.length - 1) to = { line: LINES[lineIndex + 1]!, index: Math.min(spot.index, layout[LINES[lineIndex + 1]!].length) };
    if (to === null) return;
    event.preventDefault();
    move(spot, to);
  };

  const onDragOver = (line: Line) => (event: DragEvent<HTMLDivElement>) => {
    if (dragFrom === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-chip]"));
    let index = elements.length;
    for (let i = 0; i < elements.length; i++) {
      const rect = elements[i]!.getBoundingClientRect();
      const sameRow = event.clientY >= rect.top && event.clientY <= rect.bottom;
      if ((sameRow && event.clientX < rect.left + rect.width / 2) || event.clientY < rect.top) {
        index = i;
        break;
      }
    }
    if (dropAt?.line !== line || dropAt.index !== index) setDropAt({ line, index });
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    if (dragFrom !== null && dropAt !== null) move(dragFrom, dropAt);
    setDragFrom(null);
    setDropAt(null);
  };

  return (
    <div className="flex flex-col gap-2">
      {LINES.map((line) => {
        const items = layout[line];
        const refuse = line === "hidden" && dragFrom !== null && layout[dragFrom.line][dragFrom.index]?.id === "title";
        return (
          <div key={line} className="flex items-start gap-3">
            <div className="flex w-20 shrink-0 flex-col pt-1.5">
              <span className="text-xs font-medium text-foreground">{LINE_LABELS[line]}</span>
              {line !== "hidden" && (
                <label className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <input type="checkbox" checked={layout.keep.includes(line)} onChange={() => onChange(toggleKeep(layout, line))} />
                  Keep empty
                </label>
              )}
            </div>
            <div
              onDragOver={refuse ? undefined : onDragOver(line)}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropAt(null);
              }}
              onDrop={onDrop}
              className={cn(
                "flex min-h-10 flex-1 flex-wrap items-center gap-1.5 rounded-lg border border-border p-1.5",
                line === "hidden" ? "bg-muted/40" : "bg-background",
                dropAt?.line === line && "border-primary/60",
              )}
            >
              {items.map((item, index) => (
                <span key={`${item.id}-${index}`} className="contents">
                  {dropAt?.line === line && dropAt.index === index && <InsertMark />}
                  <Chip
                    item={item}
                    line={line}
                    index={index}
                    dragging={dragFrom?.line === line && dragFrom.index === index}
                    onDragStart={() => setDragFrom({ line, index })}
                    onDragEnd={() => {
                      setDragFrom(null);
                      setDropAt(null);
                    }}
                    onForm={(form) => onChange(setForm(layout, line, index, form))}
                    onRemove={item.id === "spacer" ? () => move({ line, index }, { line: "hidden", index: 0 }) : null}
                    onKey={onKey({ line, index })}
                    chipRef={(element) => {
                      const key = `${line}:${index}`;
                      if (element === null) chips.current.delete(key);
                      else chips.current.set(key, element);
                    }}
                  />
                </span>
              ))}
              {dropAt?.line === line && dropAt.index === items.length && <InsertMark />}
              {items.length === 0 && dropAt?.line !== line && <span className="px-1 text-xs text-muted-foreground">Drop elements here</span>}
            </div>
          </div>
        );
      })}
      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
    </div>
  );
}

/** Real threads as sample cards: an inbox card, a working card and a draft when there are some. */
function usePreviewCards(): CardData[] {
  const { sections } = useCards({ archived: false });
  const all = [...sections.pinned, ...sections.inbox, ...sections.working];
  const picks: CardData[] = [];
  const add = (card: CardData | undefined) => card !== undefined && !picks.includes(card) && picks.length < 3 && picks.push(card);
  add(sections.inbox[0]);
  add(sections.working[0]);
  add(all.find((card) => card.hasDraft));
  for (const card of all) add(card);
  return picks;
}

function Preview({ layout }: { layout: Layout }) {
  const cards = usePreviewCards();
  const now = useNow(1000);
  const [width, setWidth] = useState(300);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current === null) return;
    setWidth(Math.max(200, Math.min(480, drag.current.width + event.clientX - drag.current.x)));
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-foreground">Preview</span>
      <div className="flex rounded-lg border border-border bg-muted/30 p-3">
        <div className="relative flex flex-col gap-0.5 rounded-lg bg-sidebar p-1" style={{ width }}>
          {cards.length === 0 && <span className="p-3 text-xs text-muted-foreground">Start a thread to see a preview.</span>}
          {cards.map((card) => (
            <ThreadCard key={card.thread.id} data={card} layout={layout} now={now} active={false} actions={null} />
          ))}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Preview width"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            className="absolute -right-2.5 top-1/2 h-10 w-1.5 -translate-y-1/2 cursor-ew-resize rounded-full bg-border hover:bg-primary"
          />
        </div>
      </div>
    </div>
  );
}

export function CardEditor() {
  const open = useEditorOpen();
  const { layout: saved, save } = useLayout();
  const [draft, setDraft] = useState<Layout>(saved);
  useEffect(() => {
    if (open) setDraft(saved);
    // Start from the saved layout each time the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const addSpacerTo = (line: ShownLine) => setDraft((current) => addSpacer(current, line));

  return (
    <Dialog open={open} onOpenChange={(next) => openCardEditor(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Thread cards</DialogTitle>
          <DialogDescription>Drag elements onto a line, in the order you want. Elements on Hidden do not show.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Lanes layout={draft} onChange={setDraft} />
          <div>
            <Button variant="outline" size="sm" onClick={() => addSpacerTo("top")}>
              <Plus className="size-3.5" aria-hidden />
              Spacer
            </Button>
          </div>
          <Preview layout={draft} />
        </div>
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" onClick={() => setDraft(parseLayout(DEFAULT_STORED))}>
            Reset
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => openCardEditor(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                void save(draft);
                openCardEditor(false);
              }}
            >
              Done
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
