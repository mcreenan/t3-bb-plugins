// T3 Code Inbox backend: stores the thread card layout, relays project icons from thread-icon, and
// switches the sidebar between bb's thread list and the inbox from the CLI.
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { DEFAULT_STORED, parseLayout, serializeLayout, storedLayoutSchema, type StoredLayout } from "./src/layout";
import { projectIconStateSchema } from "./src/icons";
import { NO_RULES, hiddenRulesSchema, parseRules, setRule, type HiddenRules } from "./src/hidden";
import { parseSnoozes, snoozesSchema, type Snoozes } from "./src/snooze";
import { callPeer } from "./src/shared/peers";
import { packageVersion } from "./src/shared/util";
import { BB_LIST_PROVIDER, CHANGED, ID, INBOX_PROVIDER } from "./src/constants";

export { ID };
export const CONTRACT = 1;
const THREAD_ICON = "thread-icon";
const VERSION: string = packageVersion(import.meta.url);

const iconsOutput = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  projects: z.array(projectIconStateSchema),
});

export const rpcContract = defineRpcContract({
  version: { input: z.null(), output: z.object({ id: z.string(), version: z.string(), contract: z.number() }) },
  layout: { input: z.null(), output: storedLayoutSchema },
  "layout.set": { input: storedLayoutSchema, output: storedLayoutSchema },
  "layout.reset": { input: z.null(), output: storedLayoutSchema },
  icons: { input: z.object({ projectIds: z.array(z.string()).max(500) }), output: iconsOutput },
  hidden: { input: z.null(), output: hiddenRulesSchema },
  "hidden.set": { input: hiddenRulesSchema, output: hiddenRulesSchema },
  snoozes: { input: z.null(), output: snoozesSchema },
  snooze: { input: z.object({ threadId: z.string().min(1), until: z.number().int().positive() }), output: snoozesSchema },
  unsnooze: { input: z.object({ threadId: z.string().min(1) }), output: snoozesSchema },
});

export default async function plugin(bb: BbPluginApi) {
  async function getLayout(): Promise<StoredLayout> {
    return serializeLayout(parseLayout((await bb.storage.kv.get("layout")) ?? DEFAULT_STORED));
  }
  async function setLayout(stored: StoredLayout): Promise<StoredLayout> {
    const clean = serializeLayout(parseLayout(stored));
    await bb.storage.kv.set("layout", clean);
    bb.realtime.publish(CHANGED, { layout: clean });
    return clean;
  }

  async function getRules(): Promise<HiddenRules> {
    return parseRules((await bb.storage.kv.get("hidden")) ?? NO_RULES);
  }
  async function setRules(rules: HiddenRules): Promise<HiddenRules> {
    const clean = parseRules(rules);
    await bb.storage.kv.set("hidden", clean);
    bb.realtime.publish(CHANGED, { hidden: clean });
    return clean;
  }

  async function getSnoozes(): Promise<Snoozes> {
    return parseSnoozes(await bb.storage.kv.get("snoozes"));
  }
  async function setSnooze(threadId: string, until: number | null): Promise<Snoozes> {
    const { [threadId]: _, ...rest } = await getSnoozes();
    const next = until === null ? rest : { ...rest, [threadId]: { until, at: Date.now() } };
    await bb.storage.kv.set("snoozes", next);
    bb.realtime.publish(CHANGED, { snoozes: next });
    return next;
  }

  async function view(): Promise<"inbox" | "threads"> {
    const { preferences } = await bb.sdk.system.uiPreferences.list();
    return preferences["sidebar.threadListProvider"].value === INBOX_PROVIDER ? "inbox" : "threads";
  }
  async function setView(next: "inbox" | "threads"): Promise<void> {
    const { preferences } = await bb.sdk.system.uiPreferences.list();
    await bb.sdk.system.uiPreferences.set({
      key: "sidebar.threadListProvider",
      expectedRevision: preferences["sidebar.threadListProvider"].revision,
      value: next === "inbox" ? INBOX_PROVIDER : BB_LIST_PROVIDER,
    });
  }

  bb.rpc.register(rpcContract, {
    version: () => ({ id: ID, version: VERSION, contract: CONTRACT }),
    layout: () => getLayout(),
    "layout.set": (stored) => setLayout(stored),
    "layout.reset": () => setLayout(DEFAULT_STORED),
    hidden: () => getRules(),
    "hidden.set": (rules) => setRules(rules),
    snoozes: () => getSnoozes(),
    snooze: ({ threadId, until }) => setSnooze(threadId, until),
    unsnooze: ({ threadId }) => setSnooze(threadId, null),
    icons: async ({ projectIds }) => {
      if (projectIds.length === 0) return { ok: true, projects: [] };
      const result = await callPeer<{ projects: z.infer<typeof projectIconStateSchema>[] }>(
        bb.sdk,
        THREAD_ICON,
        "icons_state",
        { projectIds },
        z.object({ projects: z.array(projectIconStateSchema) }),
      );
      return result.ok ? { ok: true, projects: result.result.projects } : { ok: false, error: result.error, projects: [] };
    },
  });

  // A deleted thread must not leave a snooze behind.
  bb.events.on("thread.deleted", async ({ thread }) => {
    if (thread.id in (await getSnoozes())) await setSnooze(thread.id, null);
  });

  const usage = [
    "Usage:",
    "  bb t3code-inbox view [inbox|threads]   show or switch the sidebar list",
    "  bb t3code-inbox layout [reset]         show the thread card layout, or reset it to the default",
    "  bb t3code-inbox hidden                 list the rules that keep threads out of the inbox",
    "  bb t3code-inbox hidden add|remove origin|section <id>",
    "                                         origin: the plugin that created the thread; section: a thread section id",
  ].join("\n");
  bb.cli.register({
    name: "t3code-inbox",
    summary: "Switch the sidebar between bb's thread list and the T3 Code inbox, and show the card layout",
    commands: [
      { name: "view", summary: "Show or switch the sidebar list", usage: "bb t3code-inbox view [inbox|threads]" },
      { name: "layout", summary: "Show the card layout, or reset it", usage: "bb t3code-inbox layout [reset]" },
      { name: "hidden", summary: "List or change what stays out of the inbox", usage: "bb t3code-inbox hidden [add|remove origin|section <id>]" },
    ],
    async run(argv) {
      if (argv[0] === "hidden") {
        const [, action, kind, id, ...extra] = argv;
        if (action !== undefined) {
          if ((action !== "add" && action !== "remove") || (kind !== "origin" && kind !== "section") || !id || extra.length > 0) {
            return { exitCode: 1, stderr: usage };
          }
          await setRules(setRule(await getRules(), kind === "origin" ? "origins" : "sections", id, action === "add"));
        }
        const rules = await getRules();
        return { exitCode: 0, stdout: `origins   ${rules.origins.join(", ") || "-"}\nsections  ${rules.sections.join(", ") || "-"}` };
      }
      const [command, value, ...rest] = argv;
      if (rest.length > 0) return { exitCode: 1, stderr: usage };
      if (command === "view") {
        if (value === undefined) return { exitCode: 0, stdout: await view() };
        if (value !== "inbox" && value !== "threads") return { exitCode: 1, stderr: `Invalid view "${value}".\n${usage}` };
        await setView(value);
        return { exitCode: 0, stdout: `sidebar shows ${value === "inbox" ? "the inbox" : "bb's thread list"}` };
      }
      if (command === "layout") {
        if (value === "reset") await setLayout(DEFAULT_STORED);
        else if (value !== undefined) return { exitCode: 1, stderr: usage };
        const layout = await getLayout();
        const lines = (["top", "middle", "bottom", "hidden"] as const).map((line) => `${line.padEnd(7)} ${layout[line].join(", ") || "-"}`);
        if (layout.keep.length > 0) lines.push(`keep    ${layout.keep.join(", ")}`);
        return { exitCode: 0, stdout: lines.join("\n") };
      }
      return { exitCode: 1, stderr: usage };
    },
  });
}
