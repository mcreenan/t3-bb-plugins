// Which section a thread card goes in, and the order inside each section.
//   pinned  - pinned, not archived; manual pin order (T3 Code keeps a Pinned section on top)
//   inbox   - not archived, not working; least recent activity first, so a card stays put until it is
//             archived or a message is sent (it then leaves for Working and comes back at the bottom)
//   working - running and not waiting on the user; most recent activity first
//   snoozed - snoozed until a wake time (see snooze.ts); soonest wake first
//   hidden  - threads another surface handles (see hidden.ts); working ones first, then most recent activity first
//   archived - most recently archived first

export type SectionId = "pinned" | "inbox" | "working" | "snoozed" | "hidden" | "archived";

export interface SectionThread {
  id: string;
  isPinned: boolean;
  isArchived: boolean;
  pinSortKey: string | null;
  pinnedAt: number | null;
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
  latestAttentionAt: number;
}

export function sectionOf(thread: SectionThread, working: boolean, hidden: boolean, snoozed = false): SectionId {
  if (thread.isArchived) return "archived";
  if (snoozed) return "snoozed";
  if (hidden) return "hidden";
  if (thread.isPinned) return "pinned";
  return working ? "working" : "inbox";
}

/** When the thread last came back to the user: what the inbox sorts on. */
export function inboxKey(thread: SectionThread): number {
  return Math.max(thread.latestAttentionAt, thread.createdAt);
}

function byPin(a: SectionThread, b: SectionThread): number {
  if (a.pinSortKey !== null && b.pinSortKey !== null) return a.pinSortKey < b.pinSortKey ? -1 : a.pinSortKey > b.pinSortKey ? 1 : 0;
  if (a.pinSortKey !== null) return -1;
  if (b.pinSortKey !== null) return 1;
  return (a.pinnedAt ?? 0) - (b.pinnedAt ?? 0);
}

const tie = (a: SectionThread, b: SectionThread) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function sortSection<T extends SectionThread>(
  section: SectionId,
  threads: readonly T[],
  isWorking: (thread: T) => boolean = () => false,
  wakeAt: (thread: T) => number = () => 0,
): T[] {
  const sorted = [...threads];
  switch (section) {
    case "pinned":
      return sorted.sort((a, b) => byPin(a, b) || tie(a, b));
    case "inbox":
      return sorted.sort((a, b) => inboxKey(a) - inboxKey(b) || tie(a, b));
    case "working":
      return sorted.sort((a, b) => b.updatedAt - a.updatedAt || tie(a, b));
    case "snoozed":
      return sorted.sort((a, b) => wakeAt(a) - wakeAt(b) || tie(a, b));
    case "hidden":
      return sorted.sort((a, b) => Number(isWorking(b)) - Number(isWorking(a)) || inboxKey(b) - inboxKey(a) || tie(a, b));
    case "archived":
      return sorted.sort((a, b) => (b.archivedAt ?? b.updatedAt) - (a.archivedAt ?? a.updatedAt) || tie(a, b));
  }
}

export function partition<T extends SectionThread>(
  threads: readonly T[],
  isWorking: (thread: T) => boolean,
  isHidden: (thread: T) => boolean,
  /** The wake time of a thread that is snoozed now, else null. */
  snoozedUntil: (thread: T) => number | null = () => null,
): Record<SectionId, T[]> {
  const buckets: Record<SectionId, T[]> = { pinned: [], inbox: [], working: [], snoozed: [], hidden: [], archived: [] };
  for (const thread of threads) buckets[sectionOf(thread, isWorking(thread), isHidden(thread), snoozedUntil(thread) !== null)].push(thread);
  return {
    pinned: sortSection("pinned", buckets.pinned),
    inbox: sortSection("inbox", buckets.inbox),
    working: sortSection("working", buckets.working),
    snoozed: sortSection("snoozed", buckets.snoozed, undefined, (thread) => snoozedUntil(thread) ?? 0),
    hidden: sortSection("hidden", buckets.hidden, isWorking),
    archived: sortSection("archived", buckets.archived),
  };
}

/** T3 Code's short relative time: now, 5m, 3h, 2d, 3w, 4mo, 1y. */
export function relativeTime(at: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - at) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(days / 365)}y`;
}

/** The live "Working 5s" duration. */
export function duration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
