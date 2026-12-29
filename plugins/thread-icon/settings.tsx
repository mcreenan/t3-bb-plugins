import { useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  COLORS,
  EMOJIS,
  GLYPH_NAMES,
  MAX_IMAGE_BYTES,
  type GlyphName,
  type ProjectIcon,
  type ProjectIconState,
} from "./icons";
import { GLYPHS } from "./glyphs";
import type { rpcContract } from "./server";
import { ProjectIconView, useIconStates } from "./view";

function describe(state: ProjectIconState): string {
  if (state.override !== null) return "Custom icon";
  if (state.discoveredPath !== null) return `Found ${state.discoveredPath}`;
  return "No icon found, showing a letter";
}

export function IconSettings() {
  const { rpc, states } = useIconStates(null);
  const [editing, setEditing] = useState<ProjectIconState | null>(null);
  const run = (promise: Promise<unknown>) =>
    promise.catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : String(cause)));

  if (states === null) {
    return <p className="text-sm text-muted-foreground">Loading projects…</p>;
  }
  return (
    <>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {states.map((state) => (
          <li key={state.projectId} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <ProjectIconView state={state} size={24} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{state.name}</div>
              <div className="truncate text-xs text-muted-foreground">{describe(state)}</div>
            </div>
            {state.override === null ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground"
                aria-label={`Scan ${state.name} for an icon again`}
                onClick={() =>
                  run(rpc.call("icon_rediscover", { projectId: state.projectId }).then(() => toast.success("Scan complete")))
                }
              >
                <Icon name="RefreshCw" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => run(rpc.call("icon_set_override", { projectId: state.projectId, icon: null }))}
              >
                Use detected
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setEditing(state)}>
              Change
            </Button>
          </li>
        ))}
      </ul>
      {editing === null ? null : (
        <IconPicker state={editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

type Tab = "glyph" | "emoji" | "image";

/** The picker for one project, loading its state first. */
export function ProjectIconPicker({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { states } = useIconStates(useMemo(() => [projectId], [projectId]));
  const state = states?.find((candidate) => candidate.projectId === projectId);
  return state === undefined ? null : <IconPicker state={state} onClose={onClose} />;
}

function IconPicker({ state, onClose }: { state: ProjectIconState; onClose: () => void }) {
  const rpc = useRpc<typeof rpcContract>();
  const onSave = (icon: ProjectIcon) =>
    rpc.call("icon_set_override", { projectId: state.projectId, icon }).then(onClose, (cause: unknown) => {
      toast.error(cause instanceof Error ? cause.message : String(cause));
    });
  const initial = state.override;
  const [tab, setTab] = useState<Tab>(initial?.kind ?? "glyph");
  const [glyph, setGlyph] = useState<GlyphName>(initial?.kind === "glyph" ? initial.name : "Rocket");
  const [color, setColor] = useState(initial?.kind === "glyph" ? initial.color : COLORS[8]!);
  const [emoji, setEmoji] = useState(initial?.kind === "emoji" ? initial.emoji : "🚀");
  const [image, setImage] = useState(initial?.kind === "image" ? initial.src : null);
  const [query, setQuery] = useState("");

  const draft: ProjectIcon | null =
    tab === "glyph"
      ? { kind: "glyph", name: glyph, color }
      : tab === "emoji"
        ? emoji.trim() === "" ? null : { kind: "emoji", emoji: emoji.trim() }
        : image === null ? null : { kind: "image", src: image };

  const pickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file === undefined) return;
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(`Pick an image smaller than ${Math.round(MAX_IMAGE_BYTES / 1024)} KB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result));
    reader.readAsDataURL(file);
  };

  const visibleGlyphs = GLYPH_NAMES.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Icon for {state.name}</DialogTitle>
          <DialogDescription>Threads in this project show this icon in the sidebar.</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-card">
            {draft === null ? null : <ProjectIconView state={{ ...state, override: draft }} size={28} />}
          </div>
          <div role="tablist" className="flex gap-1 rounded-md border border-border p-0.5">
            {(
              [
                ["glyph", "Icon"],
                ["emoji", "Emoji"],
                ["image", "Image"],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                role="tab"
                aria-selected={tab === id}
                aria-pressed={tab === id}
                variant="ghost"
                size="sm"
                className="h-7"
                onClick={() => setTab(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {tab === "glyph" ? (
          <div className="space-y-3">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search icons"
              aria-label="Search icons"
            />
            <Grid>
              {visibleGlyphs.map((name) => {
                const Glyph = GLYPHS[name];
                return (
                  <Cell key={name} label={name} selected={name === glyph} onClick={() => setGlyph(name)}>
                    <Glyph size={18} color={color} strokeWidth={2.25} />
                  </Cell>
                );
              })}
            </Grid>
            <div className="flex flex-wrap items-center gap-1.5">
              {COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Color ${swatch}`}
                  aria-pressed={swatch === color}
                  onClick={() => setColor(swatch)}
                  className={cn(
                    "size-6 cursor-pointer rounded-full border border-border",
                    swatch === color && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                  )}
                  style={{ background: swatch }}
                />
              ))}
              <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="size-6 cursor-pointer rounded border border-border bg-transparent p-0"
                />
                Custom
              </label>
            </div>
          </div>
        ) : null}

        {tab === "emoji" ? (
          <div className="space-y-3">
            <Grid>
              {EMOJIS.map((candidate) => (
                <Cell
                  key={candidate}
                  label={candidate}
                  selected={candidate === emoji}
                  onClick={() => setEmoji(candidate)}
                >
                  <span className="text-lg leading-none">{candidate}</span>
                </Cell>
              ))}
            </Grid>
            <Input
              value={emoji}
              onChange={(event) => setEmoji(event.target.value)}
              placeholder="Or type or paste any emoji"
              aria-label="Emoji"
              maxLength={32}
            />
          </div>
        ) : null}

        {tab === "image" ? (
          <div className="space-y-2 text-sm">
            <Input type="file" accept="image/png,image/svg+xml,image/x-icon,image/jpeg,image/webp,image/gif" onChange={pickFile} />
            <p className="text-xs text-muted-foreground">
              PNG, SVG, ICO, JPEG, WebP, or GIF up to {Math.round(MAX_IMAGE_BYTES / 1024)} KB. A square image looks best.
            </p>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={draft === null} onClick={() => draft !== null && onSave(draft)}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid max-h-56 grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1 overflow-y-auto rounded-md border border-border p-1.5">
      {children}
    </div>
  );
}

function Cell({
  label,
  selected,
  onClick,
  children,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex size-9 cursor-pointer items-center justify-center rounded-md hover:bg-state-hover",
        selected && "bg-state-active ring-1 ring-ring",
      )}
    >
      {children}
    </button>
  );
}
