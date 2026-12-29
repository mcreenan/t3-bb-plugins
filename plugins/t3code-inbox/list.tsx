// The sidebar list: Pinned and the inbox on top, Working, Snoozed, Hidden and Archived docked at the bottom.
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, CircleDashed, Inbox } from "lucide-react";
import {
  experimental_resolveThreadStatus,
  experimental_useSidebarThreads,
  useSdk,
  useSidebarThreadDraftIds,
  useSidebarThreadRowStatuses,
  type PluginSidebarThread,
  type PluginThreadListProps,
  type PluginThreadStatus,
} from "@get-bb/plugin-sdk/app";
import { cn } from "@/lib/utils";
import { SlimRow, ThreadCard, type CardActions, type CardData, type ChildThread } from "./card";
import { useCollapsed, useHiddenRules, useLayout, useMarkInboxMounted, useNow, useProjectIcons, useSnoozes, useWorkingSince } from "./data";
import { partition, type SectionId } from "./src/sections";
import { isHiddenThread } from "./src/hidden";
import { snoozeState } from "./src/snooze";

const PAGE = 10;

/** Whether a thread counts as working: running, and not waiting on the user. */
function isWorkingStatus(thread: PluginSidebarThread, status: PluginThreadStatus): boolean {
  return status.isWorking && !thread.hasPendingInteraction && status.indicator !== "waiting-for-input";
}

/**
 * The cards the list shows, one per thread tree: child threads fold into their root (their work counts as
 * the root's subagents), unless the root is not in view.
 */
export function useCards(options: { archived: boolean }) {
  const state = experimental_useSidebarThreads({ experimental_lifecycles: options.archived ? ["active", "archived"] : ["active"] });
  const draftIds = useSidebarThreadDraftIds();
  const rowStatuses = useSidebarThreadRowStatuses();
  const icons = useProjectIcons(useMemo(() => state.projects.map((project) => project.id), [state.projects]));
  const { rules } = useHiddenRules();
  const { snoozes, now: wakeClock, snooze, unsnooze } = useSnoozes();

  const resolved = useMemo(() => {
    const visible = state.threads.filter((thread) => !thread.isHidden);
    const byId = new Map(visible.map((thread) => [thread.id, thread]));
    const rootOf = (thread: PluginSidebarThread): PluginSidebarThread => {
      let current = thread;
      const seen = new Set<string>();
      while (current.parentThreadId !== null && !seen.has(current.id)) {
        seen.add(current.id);
        const parent = byId.get(current.parentThreadId);
        if (parent === undefined || parent.isArchived !== thread.isArchived) break;
        current = parent;
      }
      return current;
    };
    const children = new Map<string, PluginSidebarThread[]>();
    const kids = new Map<string, PluginSidebarThread[]>();
    const roots: PluginSidebarThread[] = [];
    for (const thread of visible) {
      const root = rootOf(thread);
      if (root.id === thread.id) roots.push(thread);
      else {
        children.set(root.id, [...(children.get(root.id) ?? []), thread]);
        kids.set(thread.parentThreadId!, [...(kids.get(thread.parentThreadId!) ?? []), thread]);
      }
    }
    const tree = (parentId: string, depth: number, seen: Set<string>): ChildThread[] =>
      [...(kids.get(parentId) ?? [])]
        .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
        .filter((thread) => !seen.has(thread.id) && seen.add(thread.id))
        .flatMap((thread) => [{ thread, depth }, ...tree(thread.id, depth + 1, seen)]);
    const projectNames = new Map(state.projects.map((project) => [project.id, project.name]));
    return roots.map((thread) => {
      const hidden = children.get(thread.id) ?? [];
      const hasDraft = draftIds.has(thread.id) || hidden.some((child) => draftIds.has(child.id));
      const status = experimental_resolveThreadStatus({
        thread,
        hiddenThreads: hidden,
        hasUnsubmittedDraft: hasDraft,
        rowStatus: rowStatuses.get(thread.id) ?? null,
      });
      const workingChildren = hidden.filter((child) => child.status === "active" || child.status === "starting").length;
      return {
        thread,
        status,
        hasDraft,
        working: !thread.isArchived && isWorkingStatus(thread, status),
        subagents: thread.activity.backgroundAgents + workingChildren,
        children: tree(thread.id, 1, new Set([thread.id])),
        projectName: projectNames.get(thread.projectId) ?? "Project",
      };
    });
  }, [state.threads, state.projects, draftIds, rowStatuses]);

  const workingSince = useWorkingSince(
    useMemo(() => new Map(resolved.filter((entry) => entry.working).map((entry) => [entry.thread.id, entry.thread.updatedAt])), [resolved]),
  );

  const cards = useMemo(
    () =>
      resolved.map((entry): CardData & { inWorking: boolean } => {
        const raisedHand = entry.thread.hasPendingInteraction || entry.status.indicator === "unread-error";
        const snoozed = entry.thread.isArchived ? null : snoozeState(snoozes[entry.thread.id], { raisedHand, latestAttentionAt: entry.thread.latestAttentionAt }, wakeClock);
        return {
          thread: entry.thread,
          section: "inbox",
          projectName: entry.projectName,
          icon: icons.get(entry.thread.projectId),
          status: entry.status,
          isWorking: entry.working,
          workingSince: workingSince.get(entry.thread.id) ?? null,
          hasDraft: entry.hasDraft,
          subagents: entry.subagents,
          children: entry.children,
          snoozedUntil: snoozed === "snoozed" ? snoozes[entry.thread.id]!.until : null,
          woke: snoozed === "woke",
          // Stays in Working for the grace period after it stops.
          inWorking: entry.working || (!entry.thread.isArchived && workingSince.has(entry.thread.id)),
        };
      }),
    [resolved, icons, workingSince, snoozes, wakeClock],
  );

  const sections = useMemo(() => {
    const byId = new Map(cards.map((card) => [card.thread.id, card]));
    const parts = partition(
      cards.map((card) => card.thread),
      (thread) => byId.get(thread.id)!.inWorking,
      (thread) => isHiddenThread(thread, rules),
      (thread) => byId.get(thread.id)!.snoozedUntil,
    );
    const toCards = (id: SectionId): CardData[] => parts[id].map((thread) => ({ ...byId.get(thread.id)!, section: id }));
    return {
      pinned: toCards("pinned"),
      inbox: toCards("inbox"),
      working: toCards("working"),
      snoozed: toCards("snoozed"),
      hidden: toCards("hidden"),
      archived: toCards("archived"),
    };
  }, [cards, rules]);

  return { state, sections, snooze, unsnooze };
}

function useCardActions(onNavigate: () => void, snooze: (threadId: string, until: number) => void, unsnooze: (threadId: string) => void): CardActions {
  const sdk = useSdk();
  return useMemo(() => {
    const fail = (what: string) => (error: unknown) => toast.error(`Could not ${what}: ${error instanceof Error ? error.message : String(error)}`);
    return {
      onArchive: (thread) => {
        sdk.threads.archive({ threadId: thread.id }).then(
          () =>
            toast("Thread archived", {
              action: { label: "Undo", onClick: () => void sdk.threads.unarchive({ threadId: thread.id }).catch(fail("unarchive the thread")) },
            }),
          fail("archive the thread"),
        );
      },
      onUnarchive: (thread) => void sdk.threads.unarchive({ threadId: thread.id }).catch(fail("unarchive the thread")),
      onSnooze: (thread, until) => snooze(thread.id, until),
      onUnsnooze: (thread) => unsnooze(thread.id),
      onNavigate,
    };
  }, [sdk, onNavigate, snooze, unsnooze]);
}

function MoreButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground hover:text-foreground">
      <ChevronDown className="size-4" aria-hidden />
      {label}
    </button>
  );
}

function SectionHeader({
  label,
  count,
  working = 0,
  collapsed,
  onToggle,
}: {
  label: string;
  count: string;
  working?: number;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const Chevron = collapsed ? ChevronRight : ChevronDown;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-muted-foreground hover:text-foreground"
    >
      <span className="text-start">{label}</span>
      {collapsed && working > 0 && (
        <span className="flex items-center gap-1 text-blue-700 tabular-nums dark:text-blue-400" aria-label={`${working} working`}>
          <CircleDashed className="size-3.5" aria-hidden />
          {working}
        </span>
      )}
      <span className="ms-auto tabular-nums">{count}</span>
      <Chevron className="size-3.5" aria-hidden />
    </button>
  );
}

function PinnedDivider({ count, collapsed, onToggle }: { count: number; collapsed: boolean; onToggle: () => void }) {
  const pinnedLabel = `${count} pinned ${count === 1 ? "thread" : "threads"}`;
  const hoverLabel = collapsed ? "Click to show pinned threads" : "Click to hide pinned threads";
  const line = "h-px flex-1 bg-border transition-colors group-hover/divider:bg-foreground/25 group-focus-visible/divider:bg-foreground/25";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      aria-label={collapsed ? `${pinnedLabel}. ${hoverLabel}` : hoverLabel}
      className={cn(
        "group/divider mb-2 mt-0.5 flex h-5 w-full cursor-pointer items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed ? "gap-2" : "gap-0 hover:gap-2 focus-visible:gap-2",
      )}
    >
      <span aria-hidden className={line} />
      {collapsed && (
        <span className="shrink-0 whitespace-nowrap text-[11px] leading-none text-muted-foreground tabular-nums group-hover/divider:hidden group-focus-visible/divider:hidden">
          {pinnedLabel}
        </span>
      )}
      <span className="hidden shrink-0 whitespace-nowrap text-[11px] leading-none text-muted-foreground group-hover/divider:inline group-hover/divider:text-foreground group-focus-visible/divider:inline group-focus-visible/divider:text-foreground">
        {hoverLabel}
      </span>
      <span aria-hidden className={line} />
    </button>
  );
}

export function InboxList({ activeThreadId, onNavigate }: PluginThreadListProps) {
  useMarkInboxMounted();
  const { layout } = useLayout();
  const { state, sections, snooze, unsnooze } = useCards({ archived: true });
  const actions = useCardActions(onNavigate, snooze, unsnooze);
  const now = useNow(1000);
  const [pinnedCollapsed, togglePinned] = useCollapsed("pinned", false);
  const [workingCollapsed, toggleWorking] = useCollapsed("working", false);
  const [snoozedCollapsed, toggleSnoozed] = useCollapsed("snoozed", true);
  const [hiddenCollapsed, toggleHidden] = useCollapsed("hidden", true);
  const [archivedCollapsed, toggleArchived] = useCollapsed("archived", true);
  const [hiddenShown, setHiddenShown] = useState(PAGE);
  const [archivedShown, setArchivedShown] = useState(PAGE);
  const archived = state.experimental_archived;
  // Opening a woken thread is seeing it: the Woke status clears, as in T3 Code.
  const activeWoke = [...sections.pinned, ...sections.inbox, ...sections.working, ...sections.hidden].some(
    (data) => data.woke && data.thread.id === activeThreadId,
  );
  useEffect(() => {
    if (activeWoke && activeThreadId !== null) unsnooze(activeThreadId);
  }, [activeWoke, activeThreadId, unsnooze]);

  if (state.status === "loading" && state.threads.length === 0) {
    return <div className="px-4 py-3 text-sm text-muted-foreground">Loading threads…</div>;
  }

  const card = (data: CardData) => (
    <ThreadCard
      key={data.thread.id}
      data={data}
      layout={layout}
      now={now}
      active={data.thread.id === activeThreadId}
      activeThreadId={activeThreadId}
      actions={actions}
    />
  );
  const row = (data: CardData) => <SlimRow key={data.thread.id} data={data} now={now} active={data.thread.id === activeThreadId} actions={actions} />;
  const moreHidden = sections.hidden.length - hiddenShown;
  const archivedCount = `${sections.archived.length}${archived?.hasNextPage ? "+" : ""}`;
  const moreArchived = sections.archived.length - archivedShown;
  const showMore = () => {
    setArchivedShown((shown) => shown + PAGE);
    if (moreArchived <= PAGE && archived?.hasNextPage && !archived.isFetchingNextPage) void archived.fetchNextPage();
  };

  return (
    <div className="flex min-h-full shrink-0 flex-col gap-0.5 px-2">
      {sections.pinned.length > 0 && (
        <>
          {!pinnedCollapsed && <div className="flex flex-col gap-0.5">{sections.pinned.map(row)}</div>}
          <PinnedDivider count={sections.pinned.length} collapsed={pinnedCollapsed} onToggle={togglePinned} />
        </>
      )}
      <div className="flex flex-col gap-0.5">{sections.inbox.map(card)}</div>
      {sections.inbox.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-3 py-8 text-center text-[13px] text-[var(--subtle-foreground,var(--muted-foreground))]">
          <Inbox className="size-8" strokeWidth={1.5} aria-hidden />
          No threads in inbox
        </div>
      )}
      <div className="min-h-4 flex-1" />
      {/* Docked to the bottom of the sidebar's scroll area, so Working, Snoozed, Hidden and Archived stay reachable however long the inbox is.
          Painted like the window frame the sidebar footer sits on (--sidebar under --surface-recessed, as T3 Code Themes does).
          Stops 1px short on the right so the sidebar's inset right border shows through. */}
      {(sections.working.length > 0 || sections.snoozed.length > 0 || sections.hidden.length > 0 || sections.archived.length > 0 || archived?.hasNextPage) && (
        <div className="sticky bottom-0 z-20 -ml-2 -mr-[7px] flex max-h-[55vh] shrink-0 flex-col gap-0.5 overflow-y-auto border-t border-border bg-sidebar [background-image:linear-gradient(var(--surface-recessed),var(--surface-recessed))] px-2 pb-2 pt-1">
          {sections.working.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <SectionHeader label="Working" count={String(sections.working.length)} collapsed={workingCollapsed} onToggle={toggleWorking} />
              {!workingCollapsed && sections.working.map(card)}
            </div>
          )}
          {sections.snoozed.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <SectionHeader label="Snoozed" count={String(sections.snoozed.length)} collapsed={snoozedCollapsed} onToggle={toggleSnoozed} />
              {!snoozedCollapsed && sections.snoozed.map(row)}
            </div>
          )}
          {sections.hidden.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <SectionHeader
                label="Hidden"
                count={String(sections.hidden.length)}
                working={sections.hidden.filter((data) => data.isWorking).length}
                collapsed={hiddenCollapsed}
                onToggle={toggleHidden}
              />
              {!hiddenCollapsed && sections.hidden.slice(0, hiddenShown).map(row)}
              {!hiddenCollapsed && moreHidden > 0 && (
                <MoreButton label={`Show ${Math.min(moreHidden, PAGE)} more`} onClick={() => setHiddenShown((shown) => shown + PAGE)} />
              )}
            </div>
          )}
          {(sections.archived.length > 0 || archived?.hasNextPage) && (
            <div className="flex flex-col gap-0.5">
              <SectionHeader label="Archived" count={archivedCount} collapsed={archivedCollapsed} onToggle={toggleArchived} />
              {!archivedCollapsed && sections.archived.slice(0, archivedShown).map(row)}
              {!archivedCollapsed && (moreArchived > 0 || archived?.hasNextPage) && (
                <MoreButton label={moreArchived > 0 ? `Show ${Math.min(moreArchived, PAGE)} more` : "Show more"} onClick={showMore} />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
