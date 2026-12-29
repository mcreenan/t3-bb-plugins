// Hooks shared by the list, the card editor and the commands.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useRealtime, useRpc, useSdk, type PluginBrowserBbSdk } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";
import { BB_LIST_PROVIDER, CHANGED, INBOX_PROVIDER } from "./src/constants";
import { DEFAULT_STORED, parseLayout, serializeLayout, type Layout } from "./src/layout";
import type { ProjectIconState } from "./src/icons";
import { NO_RULES, type HiddenRules } from "./src/hidden";
import type { Snoozes } from "./src/snooze";

export function useLayout() {
  const rpc = useRpc<typeof rpcContract>();
  const [layout, setLayout] = useState<Layout>(() => parseLayout(DEFAULT_STORED));
  const refetch = useCallback(() => {
    rpc.call("layout", null).then((stored) => setLayout(parseLayout(stored)), () => {});
  }, [rpc]);
  useEffect(refetch, [refetch]);
  useRealtime(CHANGED, refetch);
  const save = useCallback(
    async (next: Layout) => {
      setLayout(next);
      setLayout(parseLayout(await rpc.call("layout.set", serializeLayout(next))));
    },
    [rpc],
  );
  return { layout, save };
}

/** The rules that keep threads out of the inbox (see src/hidden.ts). */
export function useHiddenRules() {
  const rpc = useRpc<typeof rpcContract>();
  const [rules, setRules] = useState<HiddenRules>(NO_RULES);
  const refetch = useCallback(() => {
    rpc.call("hidden", null).then(setRules, () => {});
  }, [rpc]);
  useEffect(refetch, [refetch]);
  useRealtime(CHANGED, refetch);
  const save = useCallback(
    async (next: HiddenRules) => {
      setRules(next);
      setRules(await rpc.call("hidden.set", next));
    },
    [rpc],
  );
  return { rules, save };
}

/** Snoozed threads (see src/snooze.ts), and a clock that ticks when the next snooze wakes. */
export function useSnoozes() {
  const rpc = useRpc<typeof rpcContract>();
  const [snoozes, setSnoozes] = useState<Snoozes>({});
  const [now, setNow] = useState(() => Date.now());
  const refetch = useCallback(() => {
    rpc.call("snoozes", null).then(setSnoozes, () => {});
  }, [rpc]);
  useEffect(refetch, [refetch]);
  useRealtime(CHANGED, refetch);
  useEffect(() => {
    const untils = Object.values(snoozes).map((snooze) => snooze.until);
    // Moves the clock only when a wake passed since the last tick (a snooze from another device, a sleeping laptop).
    const tick = () =>
      setNow((prev) => {
        const at = Date.now();
        return untils.some((until) => until > prev && until <= at) ? at : prev;
      });
    tick();
    const armedAt = Date.now();
    const next = Math.min(...untils.filter((until) => until > armedAt));
    if (!Number.isFinite(next)) return;
    // setTimeout delays are 32-bit; a later wake re-arms when this fires. Timers pause while the Mac
    // sleeps, so also check each minute and when the window comes back.
    const timer = setTimeout(tick, Math.min(next - armedAt + 50, 2_147_483_647));
    const interval = setInterval(tick, 60_000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [snoozes, now]);
  const fail = (what: string) => (error: unknown) => {
    refetch();
    toast.error(`Could not ${what}: ${error instanceof Error ? error.message : String(error)}`);
  };
  const snooze = useCallback(
    (threadId: string, until: number) => {
      setSnoozes((current) => ({ ...current, [threadId]: { until, at: Date.now() } }));
      rpc.call("snooze", { threadId, until }).then(setSnoozes, fail("snooze the thread"));
    },
    [rpc],
  );
  const unsnooze = useCallback(
    (threadId: string) => {
      setSnoozes(({ [threadId]: _, ...rest }) => rest);
      rpc.call("unsnooze", { threadId }).then(setSnoozes, fail("wake the thread"));
    },
    [rpc],
  );
  return { snoozes, now, snooze, unsnooze };
}

/** Project icons from thread-icon; empty when that plugin is not installed. */
export function useProjectIcons(projectIds: readonly string[]): ReadonlyMap<string, ProjectIconState> {
  const rpc = useRpc<typeof rpcContract>();
  const key = [...new Set(projectIds)].sort().join("\n");
  const [icons, setIcons] = useState<ReadonlyMap<string, ProjectIconState>>(new Map());
  useEffect(() => {
    if (key === "") return;
    let live = true;
    const load = () =>
      rpc.call("icons", { projectIds: key.split("\n") }).then(
        (result) => live && setIcons(new Map(result.projects.map((state) => [state.projectId, state]))),
        () => {},
      );
    load();
    // Thread Icon publishes its changes on its own channel; a slow poll picks up a picked icon.
    const timer = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [rpc, key]);
  return icons;
}

/** A clock that ticks every `ms`, for relative times and working durations. */
export function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

// T3 Code keeps a thread in Working for 2 s after it stops, so a card does not flicker between sections
// when one turn ends and the next starts.
export const WORKING_EXIT_GRACE_MS = 2000;

/**
 * For each id that `working` reports, when it started working (as seen by this client). An id that stops
 * stays in the result for WORKING_EXIT_GRACE_MS.
 */
export function useWorkingSince(working: ReadonlyMap<string, number>): ReadonlyMap<string, number> {
  const since = useRef(new Map<string, number>());
  const leaving = useRef(new Map<string, number>());
  const [, bump] = useState(0);
  const now = Date.now();
  for (const [id, fallback] of working) {
    leaving.current.delete(id);
    if (!since.current.has(id)) since.current.set(id, Math.min(now, fallback));
  }
  for (const id of [...since.current.keys()]) {
    if (working.has(id)) continue;
    const left = leaving.current.get(id);
    if (left === undefined) leaving.current.set(id, now);
    else if (now - left >= WORKING_EXIT_GRACE_MS) {
      since.current.delete(id);
      leaving.current.delete(id);
    }
  }
  const pending = leaving.current.size > 0;
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => bump((n) => n + 1), WORKING_EXIT_GRACE_MS + 50);
    return () => clearTimeout(timer);
  }, [pending]);
  // Same entries, same Map: keeps the cards memoized between clock ticks.
  const signature = [...since.current].map(([id, at]) => `${id}:${at}`).join(",");
  const snapshot = useRef<{ signature: string; map: ReadonlyMap<string, number> }>({ signature: "", map: new Map() });
  if (snapshot.current.signature !== signature) snapshot.current = { signature, map: new Map(since.current) };
  return snapshot.current.map;
}

// Whether the inbox list is mounted right now. The provider preference can be "automatic" while the inbox
// still shows (it is the first list from a plugin), so the toggle checks both.
let inboxMounted = false;
const mountListeners = new Set<() => void>();
export function useMarkInboxMounted() {
  useEffect(() => {
    inboxMounted = true;
    mountListeners.forEach((listener) => listener());
    return () => {
      inboxMounted = false;
      mountListeners.forEach((listener) => listener());
    };
  }, []);
}
export function useInboxMounted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      mountListeners.add(listener);
      return () => void mountListeners.delete(listener);
    },
    () => inboxMounted,
  );
}

/** Flip the sidebar between bb's thread list and the inbox. */
export async function toggleInboxView(sdk: PluginBrowserBbSdk): Promise<void> {
  try {
    const { preferences } = await sdk.system.uiPreferences.list();
    const entry = preferences["sidebar.threadListProvider"];
    const showingInbox = inboxMounted || entry.value === INBOX_PROVIDER;
    await sdk.system.uiPreferences.set({
      key: "sidebar.threadListProvider",
      expectedRevision: entry.revision,
      value: showingInbox ? BB_LIST_PROVIDER : INBOX_PROVIDER,
    });
  } catch (error) {
    toast.error(`Could not switch the sidebar list: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function useToggleInboxView() {
  const sdk = useSdk();
  return useCallback(() => toggleInboxView(sdk), [sdk]);
}

/** Collapsed state of a section, kept per client. */
export function useCollapsed(key: string, initial: boolean): [boolean, () => void] {
  const storageKey = `t3code-inbox:collapsed:${key}`;
  const [collapsed, setCollapsed] = useState(() => {
    const stored = globalThis.localStorage?.getItem(storageKey);
    return stored === null || stored === undefined ? initial : stored === "1";
  });
  const toggle = useCallback(() => {
    setCollapsed((current) => {
      globalThis.localStorage?.setItem(storageKey, current ? "0" : "1");
      return !current;
    });
  }, [storageKey]);
  return [collapsed, toggle];
}
