// One thread card, drawn from the user's layout. Colors follow T3 Code's SidebarThreadRow:
// info (blue) working and woke, indigo input, emerald done, red failed, violet plan, amber draft.
import { useState, type MouseEvent, type ReactNode } from "react";
import * as HoverCard from "@radix-ui/react-hover-card";
import {
  AlarmClock,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  FolderGit2,
  GitBranch,
  Laptop,
  Pin,
  SquarePen,
  SquareTerminal,
  Undo2,
} from "lucide-react";
import {
  ThreadTitle,
  experimental_ProviderIcon as ProviderIcon,
  experimental_ThreadActionsContextMenu as ThreadActionsContextMenu,
  experimental_ThreadRowMetadata as ThreadRowMetadata,
  experimental_ThreadStatusGlyph as ThreadStatusGlyph,
  experimental_useProviders,
  experimental_useSidebarThreadSplit,
  useBbNavigate,
  useSidebarThreadShortcut,
  type PluginSidebarThread,
  type PluginThreadActionTarget,
  type PluginThreadStatus,
} from "@get-bb/plugin-sdk/app";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GLYPHS } from "./glyphs";
import { COLORS, type ProjectIconState } from "./src/icons";
import type { Item, Layout, ShownLine } from "./src/layout";
import { duration, relativeTime, type SectionId } from "./src/sections";
import { snoozePresets, snoozeWakeLabel } from "./src/snooze";
import { useCollapsed } from "./data";

export interface CardData {
  thread: PluginSidebarThread;
  section: SectionId;
  projectName: string;
  icon: ProjectIconState | undefined;
  status: PluginThreadStatus;
  isWorking: boolean;
  workingSince: number | null;
  hasDraft: boolean;
  /** Background agents plus working child threads. */
  subagents: number;
  /** Child threads folded into this card, in tree order (oldest first under each parent). */
  children: ChildThread[];
  /** The wake time while the thread is snoozed, else null. */
  snoozedUntil: number | null;
  /** The snooze ended and the user has not opened the thread since. */
  woke: boolean;
}

export interface ChildThread {
  thread: PluginSidebarThread;
  /** 1 for a direct child, 2 for a grandchild, and so on. */
  depth: number;
}

export interface CardActions {
  onArchive(thread: PluginSidebarThread): void;
  onUnarchive(thread: PluginSidebarThread): void;
  onSnooze(thread: PluginSidebarThread, until: number): void;
  /** Wakes a snoozed thread, or clears Woke from a woken one. */
  onUnsnooze(thread: PluginSidebarThread): void;
  onNavigate(): void;
}

const MUTED = "text-muted-foreground";

function letterColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) | 0;
  return COLORS[Math.abs(hash) % COLORS.length]!;
}

export function ProjectIcon({ name, state, className }: { name: string; state: ProjectIconState | undefined; className?: string }) {
  const icon = state?.override ?? state?.discovered ?? null;
  const box = cn("inline-flex size-4 shrink-0 items-center justify-center", className);
  if (icon?.kind === "image") return <img src={icon.src} alt="" draggable={false} className={cn(box, "rounded-[3px] object-contain")} />;
  if (icon?.kind === "emoji") return <span aria-hidden className={cn(box, "text-[13px] leading-none")}>{icon.emoji}</span>;
  if (icon?.kind === "glyph") {
    const Glyph = GLYPHS[icon.name];
    return <Glyph aria-hidden color={icon.color} strokeWidth={2.25} className={box} />;
  }
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? "?";
  return (
    <span aria-hidden className={cn(box, "rounded-[4px] text-[10px] font-bold leading-none text-white")} style={{ background: letterColor(name) }}>
      {letter}
    </span>
  );
}

function absoluteTime(at: number): string {
  return new Date(at).toLocaleString();
}

function cardTime(data: CardData): number {
  return data.section === "archived" ? (data.thread.archivedAt ?? data.thread.updatedAt) : Math.max(data.thread.latestAttentionAt, data.thread.createdAt);
}

/** What shows in the time slot when the card is not hovered: a status, else the relative time. */
function StatusOrTime({ data, now }: { data: CardData; now: number }) {
  const shortcut = useSidebarThreadShortcut(data.thread.id);
  const text = "flex shrink-0 items-center gap-1 text-xs tabular-nums whitespace-nowrap";
  if (shortcut !== null) {
    return <span className="shrink-0 rounded border border-border px-1 text-[10px] text-muted-foreground">{shortcut.label}</span>;
  }
  if (data.snoozedUntil !== null) {
    return (
      <span className={cn(text, MUTED)} title={`Wakes ${absoluteTime(data.snoozedUntil)}`}>
        {snoozeWakeLabel(data.snoozedUntil, now)}
      </span>
    );
  }
  if (data.isWorking) {
    const since = data.workingSince ?? data.thread.updatedAt;
    return (
      <span className={cn(text, "text-blue-700 dark:text-blue-400")}>
        <CircleDashed className="size-3.5" aria-hidden />
        Working {duration(now - since)}
      </span>
    );
  }
  const runtime = data.thread.runtimeStatus as string;
  switch (data.status.indicator) {
    case "waiting-for-input":
      return <span className={cn(text, "text-indigo-600 dark:text-indigo-300")}>Needs input</span>;
    case "unread-error":
      return (
        <span className={cn(text, "text-red-700 dark:text-red-400")}>
          <CircleAlert className="size-3.5" aria-hidden />
          Failed
        </span>
      );
    case "queued-failed":
      return <span className={cn(text, "text-red-700 dark:text-red-400")}>Send failed</span>;
    case "queued-waiting":
      return <span className={cn(text, MUTED)}>Queued</span>;
    case "plan-mode":
      return <span className={cn(text, "text-violet-600 dark:text-violet-300")}>Plan ready</span>;
  }
  // Below a request or a failure, above Done, as in T3 Code.
  if (data.woke) {
    return (
      <span className={cn(text, "text-blue-700 dark:text-blue-400")} title="Woke from snooze">
        <AlarmClock className="size-3.5" aria-hidden />
        Woke
      </span>
    );
  }
  if (data.status.indicator === "unread-success") {
    return (
      <span className={cn(text, "text-emerald-700 dark:text-emerald-400")}>
        <CircleCheck className="size-3.5" aria-hidden />
        Done
      </span>
    );
  }
  if (data.status.rowStatus !== null) {
    return (
      <span className={cn(text, MUTED)}>
        <ThreadStatusGlyph indicator={data.status.indicator} rowStatus={data.status.rowStatus} size="compact" />
        {data.status.rowStatus.label}
      </span>
    );
  }
  if (runtime === "provisioning" || runtime === "waiting-for-host") return <span className={cn(text, MUTED)}>Connecting</span>;
  const at = cardTime(data);
  return (
    <span className={cn(text, MUTED)} title={absoluteTime(at)}>
      {relativeTime(at, now)}
    </span>
  );
}

/** The clock button and its wake times. On a woken card it is the blue alarm, and the menu leads with Dismiss. */
function SnoozeMenu({ data, actions, onOpenChange }: { data: CardData; actions: CardActions; onOpenChange: (open: boolean) => void }) {
  const [presets, setPresets] = useState(() => snoozePresets(new Date()));
  const label = data.woke ? "Woke from snooze" : "Snooze thread";
  const Icon = data.woke ? AlarmClock : Clock;
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        // Read the clock on each opening, so "In 1 hour" starts now.
        if (open) setPresets(snoozePresets(new Date()));
        onOpenChange(open);
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={label}
          aria-label={label}
          onClick={(event) => event.stopPropagation()}
          className={cn(
            "-my-1 inline-flex h-7 items-center rounded-md px-1.5 hover:bg-foreground/10",
            data.woke ? "text-blue-700 dark:text-blue-400" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48" mobileTitle={label}>
        {data.woke && (
          <>
            <DropdownMenuItem onSelect={() => actions.onUnsnooze(data.thread)}>Dismiss Woke</DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {presets.map((preset) => (
          <DropdownMenuItem key={preset.label} onSelect={() => actions.onSnooze(data.thread, preset.until)}>
            {preset.label}
            <DropdownMenuShortcut className="tracking-normal">{wakeTime(preset.until)}</DropdownMenuShortcut>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "6:00 PM" today, else "Thu 9:00 AM". */
function wakeTime(at: number): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
}

function HoverActions({ data, actions, onMenuOpenChange }: { data: CardData; actions: CardActions; onMenuOpenChange: (open: boolean) => void }) {
  const button = "-my-1 inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:bg-foreground/10 hover:text-foreground";
  const stop = (run: () => void) => (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    run();
  };
  if (data.section === "archived") {
    return (
      <button type="button" className={button} title="Unarchive thread" onClick={stop(() => actions.onUnarchive(data.thread))}>
        <Undo2 className="size-3.5" aria-hidden />
        Unarchive
      </button>
    );
  }
  if (data.section === "snoozed") {
    return (
      <button type="button" className={button} title="Wake thread now" onClick={stop(() => actions.onUnsnooze(data.thread))}>
        <AlarmClock className="size-3.5" aria-hidden />
        Wake
      </button>
    );
  }
  return (
    <>
      <SnoozeMenu data={data} actions={actions} onOpenChange={onMenuOpenChange} />
      <button type="button" className={button} title="Archive thread" onClick={stop(() => actions.onArchive(data.thread))}>
        <Check className="size-3.5" aria-hidden />
        Archive
      </button>
    </>
  );
}

function TimeSlot({ data, now, actions }: { data: CardData; now: number; actions: CardActions | null }) {
  // An open menu keeps the actions shown after the pointer leaves the card for the menu.
  const [menuOpen, setMenuOpen] = useState(false);
  if (actions === null) return <StatusOrTime data={data} now={now} />;
  return (
    <>
      <span className={cn("flex shrink-0 group-hover/card:hidden", menuOpen && "hidden")}>
        <StatusOrTime data={data} now={now} />
      </span>
      <span className={cn("relative z-10 hidden shrink-0 items-center gap-0.5 group-hover/card:flex", menuOpen && "flex")}>
        <HoverActions data={data} actions={actions} onMenuOpenChange={setMenuOpen} />
      </span>
    </>
  );
}

function ProviderMark({ providerId }: { providerId: string }) {
  const { providers } = experimental_useProviders();
  const provider = providers.find((entry) => entry.id === providerId) ?? { id: providerId };
  return <ProviderIcon providerKind="agent" provider={provider} aria-hidden className="size-4 shrink-0 text-muted-foreground opacity-70" />;
}

function actionTarget(thread: PluginSidebarThread): PluginThreadActionTarget {
  const env = thread.environment;
  return { ...thread, environment: env?.id ? { id: env.id, path: env.path } : null };
}

/** Whether an element has something to draw: lines with nothing to draw fold away. */
function present(item: Item, data: CardData): boolean {
  const env = data.thread.environment;
  switch (item.id) {
    case "title":
    case "projectIcon":
    case "projectName":
    case "time":
    case "agents":
      return true;
    case "environment":
      return (data.thread.host?.name ?? env?.name ?? null) !== null;
    case "branch":
      return (env?.branchName ?? null) !== null;
    case "terminals":
      return data.thread.activity.backgroundCommands > 0;
    case "subagents":
      return data.subagents > 0;
    case "pullRequest":
    case "spacer":
      return false;
  }
}

function Element({ item, data, now, actions }: { item: Item; data: CardData; now: number; actions: CardActions | null }) {
  const { thread } = data;
  const secondary = "flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground";
  switch (item.id) {
    case "title": {
      const receded = !thread.isUnread || data.isWorking;
      return (
        <span
          className={cn(
            "min-w-0 flex-1 text-start text-sm",
            item.form === "wrap" ? "line-clamp-2 break-words" : "truncate",
            receded ? "font-normal text-foreground/75 group-hover/card:text-foreground" : "font-medium text-foreground",
          )}
        >
          <ThreadTitle threadId={thread.id} />
        </span>
      );
    }
    case "projectIcon":
      return <ProjectIcon name={data.projectName} state={data.icon} />;
    case "projectName":
      return <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">{data.projectName}</span>;
    case "environment": {
      const label = thread.host?.name ?? thread.environment?.name;
      if (label == null) return null;
      return (
        <span className={secondary} title={label}>
          <Laptop className="size-3.5 shrink-0" aria-hidden />
          {item.form === "wide" && <span className="truncate">{label}</span>}
        </span>
      );
    }
    case "branch": {
      const branch = thread.environment?.branchName;
      if (branch == null) return null;
      const Icon = thread.environment?.isWorktree ? FolderGit2 : GitBranch;
      return (
        <span className={secondary} title={branch}>
          {item.form === "wide" && <Icon className="size-3.5 shrink-0" aria-hidden />}
          <span className="truncate">{branch}</span>
        </span>
      );
    }
    case "terminals":
      if (thread.activity.backgroundCommands === 0) return null;
      return (
        <span className={secondary} title="Running terminals">
          <SquareTerminal className="size-3.5" aria-hidden />
          {thread.activity.backgroundCommands}
        </span>
      );
    case "subagents":
      if (data.subagents === 0) return null;
      return (
        <span className={secondary} title="Running subagents">
          <Bot className="size-3.5" aria-hidden />
          {data.subagents}
        </span>
      );
    case "pullRequest":
      return (
        <span className="flex shrink-0 items-center text-xs font-normal tabular-nums">
          <ThreadRowMetadata thread={thread} />
        </span>
      );
    case "agents":
      return <ProviderMark providerId={thread.providerId} />;
    case "time":
      return <TimeSlot data={data} now={now} actions={actions} />;
    case "spacer":
      return <span className="flex-1" />;
  }
}

function CardLine({ line, layout, data, now, actions, lead }: { line: ShownLine; layout: Layout; data: CardData; now: number; actions: CardActions | null; lead?: ReactNode }) {
  const items = layout[line];
  const visible = items.some((item) => present(item, data)) || layout.keep.includes(line) || lead != null;
  if (!visible) return null;
  return (
    <div className="flex min-h-5 min-w-0 items-center gap-1.5">
      {lead}
      {items.map((item, index) => (
        <Element key={`${item.id}-${index}`} item={item} data={data} now={now} actions={actions} />
      ))}
    </div>
  );
}

/** Hover popover beside a card: title, project, machine, branch and provider. */
function Details({ data }: { data: CardData }) {
  const { providers } = experimental_useProviders();
  const { thread } = data;
  const row = "flex items-center gap-2.5 text-sm text-muted-foreground";
  return (
    <div className="flex min-w-56 max-w-80 flex-col gap-2 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
      <div className="text-sm font-medium text-foreground">
        <ThreadTitle threadId={thread.id} />
      </div>
      <div className={row}>
        <ProjectIcon name={data.projectName} state={data.icon} />
        <span className="truncate">{data.projectName}</span>
      </div>
      {thread.host !== null && (
        <div className={row}>
          <Laptop className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{thread.host.name}</span>
        </div>
      )}
      {thread.environment?.branchName != null && (
        <div className={row}>
          <GitBranch className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{thread.environment.branchName}</span>
        </div>
      )}
      <div className={row}>
        <ProviderMark providerId={thread.providerId} />
        <span className="truncate">{providers.find((entry) => entry.id === thread.providerId)?.displayName ?? thread.providerId}</span>
      </div>
    </div>
  );
}

function surface(data: CardData, active: boolean): string {
  if (active) return "bg-foreground/[0.08]";
  if (data.hasDraft) return "bg-amber-500/[0.06] hover:bg-amber-500/[0.1]";
  return "hover:bg-foreground/[0.05]";
}

function ThreadLink({ thread, actions, details }: { thread: PluginSidebarThread; actions: CardActions; details?: ReactNode }) {
  const navigate = useBbNavigate();
  const { splitProps } = experimental_useSidebarThreadSplit(thread.id);
  const shortcut = useSidebarThreadShortcut(thread.id);
  // Last child of the card, so thread-icon (which decorates the element after each row anchor)
  // leaves these cards alone.
  const link = (
    <a
      href={thread.href}
      aria-label={thread.displayTitle}
      aria-keyshortcuts={shortcut?.ariaKeyshortcuts}
      data-sidebar-thread-shortcut-target=""
      data-sidebar-thread-id={thread.id}
      draggable={false}
      className="absolute inset-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
      {...splitProps}
      onClick={(event) => {
        if (event.button !== 0 || event.altKey || event.shiftKey) return;
        event.preventDefault();
        navigate.toThread(thread.id, { split: event.metaKey || event.ctrlKey });
        actions.onNavigate();
      }}
    />
  );
  if (details === undefined) return link;
  // The popover hangs off the link (the card's hover surface), so bb's context menu keeps the card itself.
  return (
    <HoverCard.Root openDelay={700} closeDelay={100}>
      <HoverCard.Trigger asChild>{link}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content side="right" align="start" sideOffset={12} className="z-50">
          {details}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

// Tree guides for child threads. The first guide runs down from the toggle's chevron, which sits under the
// project icon; each deeper level steps in so its guide sits under the parent row's title.
const GUIDE_X = 20;
const GUIDE_STEP = 16;
const ELBOW = 8;
const guideX = (depth: number) => GUIDE_X + (depth - 1) * GUIDE_STEP;

/** Whether the tree at `depth` carries on below row `index` (another sibling follows before the branch ends). */
function continues(children: readonly ChildThread[], index: number, depth: number): boolean {
  for (const next of children.slice(index + 1)) {
    if (next.depth < depth) return false;
    if (next.depth === depth) return true;
  }
  return false;
}

/** A child thread inside its root card: tree guide, title and age only. */
function ChildRow({ rows, index, now, active, actions }: { rows: readonly ChildThread[]; index: number; now: number; active: boolean; actions: CardActions }) {
  const child = rows[index]!;
  const guide = "pointer-events-none absolute w-px bg-border";
  const x = guideX(child.depth);
  return (
    <div className="relative flex min-h-7 items-stretch pe-1.5" style={{ paddingInlineStart: x + ELBOW + 2 }}>
      {Array.from({ length: child.depth - 1 }, (_, level) =>
        continues(rows, index, level + 1) ? <span key={level} className={cn(guide, "inset-y-0")} style={{ left: guideX(level + 1) - 0.5 }} /> : null,
      )}
      <span className={cn(guide, "top-0", continues(rows, index, child.depth) ? "bottom-0" : "h-1/2")} style={{ left: x - 0.5 }} />
      <span className="pointer-events-none absolute top-1/2 h-px bg-border" style={{ left: x, width: ELBOW }} />
      <ThreadActionsContextMenu thread={actionTarget(child.thread)}>
        <div
          className={cn(
            "group/card relative isolate flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1 transition-colors",
            active ? "bg-foreground/[0.08]" : "hover:bg-foreground/[0.06]",
          )}
        >
          <span className="min-w-0 flex-1 truncate text-[13px] text-foreground/75 group-hover/card:text-foreground">
            <ThreadTitle threadId={child.thread.id} />
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{relativeTime(child.thread.createdAt, now)}</span>
          <ThreadLink thread={child.thread} actions={actions} />
        </div>
      </ThreadActionsContextMenu>
    </div>
  );
}

export function ThreadCard({
  data,
  layout,
  now,
  active,
  activeThreadId = null,
  actions,
}: {
  data: CardData;
  layout: Layout;
  now: number;
  active: boolean;
  activeThreadId?: string | null;
  /** Null in the editor preview: no link, menu, hover actions, popover or child threads. */
  actions: CardActions | null;
}) {
  const [childrenCollapsed, toggleChildren] = useCollapsed(`children:${data.thread.id}`, true);
  const showChildren = actions !== null && data.children.length > 0;
  const expanded = showChildren && !childrenCollapsed;
  const Chevron = childrenCollapsed ? ChevronRight : ChevronDown;
  const draftMark = data.hasDraft ? <SquarePen className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Unsent draft" /> : null;
  // The surface is on the outer box, so an expanded card and its child threads read as one object.
  const body = (
    <div className="group/card relative isolate flex flex-col gap-0.5 px-3 py-2">
      <CardLine line="top" layout={layout} data={data} now={now} actions={actions} lead={draftMark} />
      <CardLine line="middle" layout={layout} data={data} now={now} actions={actions} />
      <CardLine line="bottom" layout={layout} data={data} now={now} actions={actions} />
      {showChildren && (
        <button
          type="button"
          onClick={toggleChildren}
          aria-expanded={!childrenCollapsed}
          className="relative z-10 -mx-1 -mb-1 flex w-fit items-center gap-1 rounded-md px-1 py-0.5 text-xs text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
        >
          <Chevron className="size-4" aria-hidden />
          {data.children.length} child {data.children.length === 1 ? "thread" : "threads"}
        </button>
      )}
      {actions !== null && <ThreadLink thread={data.thread} actions={actions} details={<Details data={data} />} />}
    </div>
  );
  return (
    <div
      className={cn(
        "relative isolate flex flex-col rounded-lg transition-colors",
        surface(data, active),
        data.section === "working" && !active && "opacity-70 hover:opacity-100",
      )}
    >
      {actions === null ? body : <ThreadActionsContextMenu thread={actionTarget(data.thread)}>{body}</ThreadActionsContextMenu>}
      {expanded && actions !== null && (
        <div className="-mt-1 flex flex-col pb-1.5">
          {data.children.map((child, index) => (
            <ChildRow key={child.thread.id} rows={data.children} index={index} now={now} active={child.thread.id === activeThreadId} actions={actions} />
          ))}
        </div>
      )}
    </div>
  );
}

/** A pinned, snoozed, hidden or archived thread: one slim line, as in T3 Code's Settled list. Only pinned rows keep the icon's color. */
export function SlimRow({ data, now, active, actions }: { data: CardData; now: number; active: boolean; actions: CardActions }) {
  const dim = !active && data.section !== "pinned";
  return (
    <ThreadActionsContextMenu thread={actionTarget(data.thread)}>
      <div className={cn("group/card relative isolate flex min-h-8 items-center gap-2.5 rounded-lg px-3 py-1.5 transition-colors", surface(data, active))}>
        {data.section === "pinned" && <Pin className="-me-1 size-3.5 shrink-0 text-muted-foreground" aria-label="Pinned" />}
        <ProjectIcon
          name={data.projectName}
          state={data.icon}
          className={cn(dim && "opacity-40 grayscale group-hover/card:opacity-100 group-hover/card:grayscale-0")}
        />
        {data.hasDraft && <SquarePen className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Unsent draft" />}
        <span className="min-w-0 flex-1 truncate text-[13px] text-foreground/75 group-hover/card:text-foreground">
          <ThreadTitle threadId={data.thread.id} />
        </span>
        <TimeSlot data={data} now={now} actions={actions} />
        <ThreadLink thread={data.thread} actions={actions} />
      </div>
    </ThreadActionsContextMenu>
  );
}
