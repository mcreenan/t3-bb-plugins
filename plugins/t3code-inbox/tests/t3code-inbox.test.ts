import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";
import { DEFAULT_STORED, moveItem, parseLayout, serializeLayout } from "../src/layout";
import { partition, type SectionThread } from "../src/sections";
import { snoozeState } from "../src/snooze";

const PKG_VERSION: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test("version answers, and the layout saves, cleans and resets", async () => {
  const { bb, harness } = createFakePluginHost({ pluginId: "t3code-inbox" });
  await plugin(bb);
  const call = (method: string, input: unknown) => harness.behavior.callRpc(method as never, input as never) as Promise<any>;
  assert.deepEqual(await call("version", null), { id: "t3code-inbox", version: PKG_VERSION, contract: 1 });
  assert.deepEqual(await call("layout", null), DEFAULT_STORED);
  const saved = await call("layout.set", { top: ["title", "time", "bogus"], middle: [], bottom: [], hidden: [], keep: ["bottom"] });
  assert.deepEqual(saved.top, ["title:truncate", "time"]);
  assert.ok(saved.hidden.includes("projectIcon"));
  assert.deepEqual(await call("layout", null), saved);
  assert.match((await harness.behavior.runCli(["layout"])).stdout ?? "", /^top\s+title:truncate, time/);
  assert.deepEqual(await call("layout.reset", null), DEFAULT_STORED);
  assert.notEqual((await harness.behavior.runCli(["view", "sideways"])).exitCode, 0);
  await harness.lifecycle.dispose();
});

test("the hidden rules save from the CLI and RPC", async () => {
  const { bb, harness } = createFakePluginHost({ pluginId: "t3code-inbox" });
  await plugin(bb);
  const call = (method: string, input: unknown) => harness.behavior.callRpc(method as never, input as never) as Promise<any>;
  assert.deepEqual(await call("hidden", null), { origins: [], sections: [] });
  await harness.behavior.runCli(["hidden", "add", "origin", "my-plugin"]);
  await harness.behavior.runCli(["hidden", "add", "section", "sec_1"]);
  await harness.behavior.runCli(["hidden", "remove", "section", "sec_1"]);
  assert.deepEqual(await call("hidden", null), { origins: ["my-plugin"], sections: [] });
  assert.notEqual((await harness.behavior.runCli(["hidden", "add", "project", "x"])).exitCode, 0);
  await harness.lifecycle.dispose();
});

test("the title never hides and only the spacer repeats", () => {
  const layout = parseLayout({ top: ["time", "time", "spacer", "spacer"], middle: [], bottom: [], hidden: ["title", "branch:nope"], keep: [] });
  assert.deepEqual(serializeLayout(layout).top, ["time", "spacer", "spacer"]);
  assert.equal(layout.middle[0]?.id, "title");
  assert.deepEqual(layout.hidden.find((item) => item.id === "branch"), { id: "branch", form: "wide" });
  const titleAt = { line: "middle" as const, index: 0 };
  assert.equal(moveItem(layout, titleAt, { line: "hidden", index: 0 }), layout);
  const withoutSpacer = moveItem(layout, { line: "top", index: 1 }, { line: "hidden", index: 0 });
  assert.deepEqual(serializeLayout(withoutSpacer).top, ["time", "spacer"]);
  assert.ok(!withoutSpacer.hidden.some((item) => item.id === "spacer"));
});

test("sections: pinned by pin order, inbox oldest first, working newest first, archived newest archive first", () => {
  const thread = (id: string, fields: Partial<SectionThread>): SectionThread => ({
    id,
    isPinned: false,
    isArchived: false,
    pinSortKey: null,
    pinnedAt: null,
    archivedAt: null,
    createdAt: 0,
    updatedAt: 0,
    latestAttentionAt: 0,
    ...fields,
  });
  const threads = [
    thread("inbox-new", { latestAttentionAt: 300 }),
    thread("inbox-old", { latestAttentionAt: 100 }),
    thread("work-old", { updatedAt: 10 }),
    thread("work-new", { updatedAt: 20 }),
    thread("pin-b", { isPinned: true, pinnedAt: 1 }),
    thread("pin-a", { isPinned: true, pinSortKey: "a", pinnedAt: 5 }),
    thread("archived-old", { isArchived: true, archivedAt: 1 }),
    thread("archived-new", { isArchived: true, archivedAt: 9 }),
    thread("hidden-old", { latestAttentionAt: 50 }),
    thread("hidden-new", { latestAttentionAt: 60 }),
    thread("hidden-pin", { isPinned: true, latestAttentionAt: 40 }),
    thread("hidden-work", { updatedAt: 15, latestAttentionAt: 10 }),
    thread("hidden-archived", { isArchived: true, archivedAt: 5 }),
    thread("snoozed-late", { isPinned: true }),
    thread("snoozed-soon", {}),
  ];
  const wakes: Record<string, number> = { "snoozed-late": 900, "snoozed-soon": 500 };
  const parts = partition(
    threads,
    (t) => t.id.startsWith("work") || t.id === "hidden-work",
    (t) => t.id.startsWith("hidden"),
    (t) => wakes[t.id] ?? null,
  );
  const ids = (list: SectionThread[]) => list.map((t) => t.id);
  assert.deepEqual(ids(parts.pinned), ["pin-a", "pin-b"]);
  assert.deepEqual(ids(parts.inbox), ["inbox-old", "inbox-new"]);
  assert.deepEqual(ids(parts.working), ["work-new", "work-old"]);
  assert.deepEqual(ids(parts.snoozed), ["snoozed-soon", "snoozed-late"]);
  assert.deepEqual(ids(parts.hidden), ["hidden-work", "hidden-new", "hidden-old", "hidden-pin"]);
  assert.deepEqual(ids(parts.archived), ["archived-new", "hidden-archived", "archived-old"]);
});

test("a snooze hides a thread until its wake time or a new request, then shows Woke until cleared", async () => {
  const snooze = { until: 1000, at: 100 };
  const quiet = { raisedHand: false, latestAttentionAt: 50 };
  assert.equal(snoozeState(undefined, quiet, 500), null);
  assert.equal(snoozeState(snooze, quiet, 500), "snoozed");
  assert.equal(snoozeState(snooze, { raisedHand: false, latestAttentionAt: 400 }, 500), "snoozed");
  assert.equal(snoozeState(snooze, { raisedHand: true, latestAttentionAt: 50 }, 500), "snoozed");
  assert.equal(snoozeState(snooze, { raisedHand: true, latestAttentionAt: 400 }, 500), "woke");
  assert.equal(snoozeState(snooze, quiet, 1000), "woke");

  const { bb, harness } = createFakePluginHost({ pluginId: "t3code-inbox" });
  await plugin(bb);
  const call = (method: string, input: unknown) => harness.behavior.callRpc(method as never, input as never) as Promise<any>;
  await call("snooze", { threadId: "thr_a", until: 5000 });
  await call("snooze", { threadId: "thr_b", until: 6000 });
  assert.equal((await call("snoozes", null)).thr_a.until, 5000);
  assert.deepEqual(Object.keys(await call("unsnooze", { threadId: "thr_a" })), ["thr_b"]);
  await harness.lifecycle.dispose();
});
