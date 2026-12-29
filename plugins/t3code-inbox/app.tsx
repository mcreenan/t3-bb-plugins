// T3 Code Inbox frontend: the sidebar thread list, the Inbox/Threads toggle (sidebar footer and command
// palette), and the thread card editor.
import { Inbox } from "lucide-react";
import { useMemo } from "react";
import { definePluginApp, experimental_useSidebarThreads, useSdk, type PluginBrowserBbSdk } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import { CardEditor, openCardEditor } from "./editor";
import { toggleInboxView, useHiddenRules, useInboxMounted, useToggleInboxView } from "./data";
import { InboxList } from "./list";
import { ID, LIST_SLOT } from "./src/constants";
import { setRule, type HiddenKind } from "./src/hidden";

const INBOX_ICON = `${ID}/inbox`;

// bb takes only a plain function component for an app icon; lucide's icons are forwardRef objects.
function InboxIcon({ className }: { className?: string }) {
  return <Inbox className={className} />;
}

// Footer actions and commands get no SDK; the always-mounted overlay hands it over.
let sdk: PluginBrowserBbSdk | null = null;
function Overlay() {
  sdk = useSdk();
  return <CardEditor />;
}

function toggle() {
  if (sdk !== null) void toggleInboxView(sdk);
}

interface RuleOption {
  id: string;
  label: string;
  count: number;
}

/** What keeps threads out of the inbox: the plugin that created them, or the section they are filed in. */
function HiddenSettings() {
  const state = experimental_useSidebarThreads({ experimental_lifecycles: ["active"] });
  const { rules, save } = useHiddenRules();
  const options = useMemo(() => {
    const tally = (key: (thread: (typeof state.threads)[number]) => string | null) => {
      const counts = new Map<string, number>();
      for (const thread of state.threads) {
        const id = key(thread);
        if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return counts;
    };
    const originCounts = tally((thread) => thread.originPluginId);
    const sectionCounts = tally((thread) => thread.sectionId);
    const sectionNames = new Map(state.sections.map((section) => [section.id, section.name]));
    const list = (ids: Iterable<string>, counts: Map<string, number>, label: (id: string) => string): RuleOption[] =>
      [...new Set(ids)].map((id) => ({ id, label: label(id), count: counts.get(id) ?? 0 })).sort((a, b) => a.label.localeCompare(b.label));
    return {
      origins: list([...originCounts.keys(), ...rules.origins], originCounts, (id) => id),
      sections: list([...sectionNames.keys(), ...rules.sections], sectionCounts, (id) => sectionNames.get(id) ?? id),
    };
  }, [state.threads, state.sections, rules]);

  const group = (kind: HiddenKind, title: string, empty: string) => (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-foreground">{title}</span>
      {options[kind].length === 0 && <span className="text-xs text-muted-foreground">{empty}</span>}
      {options[kind].map((option) => (
        <label key={option.id} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={rules[kind].includes(option.id)}
            onChange={(event) => void save(setRule(rules, kind, option.id, event.target.checked))}
          />
          <span className="min-w-0 flex-1 truncate">{option.label}</span>
          <span className="tabular-nums text-muted-foreground">{option.count}</span>
        </label>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <span className="text-muted-foreground">
        Keep threads that another surface handles out of the inbox and Working. They go to the Hidden section, running ones first, and to
        the Archived section once archived.
      </span>
      {group("origins", "Created by plugin", "No open thread was created by a plugin.")}
      {group("sections", "Filed in section", "There are no thread sections.")}
    </div>
  );
}

function Settings() {
  const showing = useInboxMounted();
  const toggleView = useToggleInboxView();
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">
          The sidebar shows {showing ? "the inbox" : "bb's thread list"}. The inbox button in the sidebar footer switches it too.
        </span>
        <Button variant="outline" size="sm" onClick={toggleView}>
          {showing ? "Show bb's thread list" : "Show the inbox"}
        </Button>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Choose which elements each thread card shows, on which line, and in what order.</span>
        <Button variant="outline" size="sm" onClick={() => openCardEditor()}>
          Customize cards
        </Button>
      </div>
      <HiddenSettings />
    </div>
  );
}

export default definePluginApp((app) => {
  app.experimental_icons.register({ name: INBOX_ICON, component: InboxIcon });
  app.slots.experimental_threadList({
    id: LIST_SLOT,
    title: "T3 Code Inbox",
    description: "Threads that need you on top, Working and Archived below.",
    component: InboxList,
  });
  app.slots.experimental_appOverlay({ id: "editor", component: Overlay });
  app.slots.settingsSection({
    id: "inbox",
    title: "Inbox",
    description: "Switch the sidebar list, lay out the thread cards, and choose what stays out of the inbox.",
    component: Settings,
  });
  app.experimental_sidebarFooter.register({
    kind: "action",
    id: "toggle",
    label: "Switch between the inbox and the thread list",
    icon: INBOX_ICON,
    onActivate: toggle,
  });
  app.commands.register({
    id: "toggle",
    title: "Inbox: switch between the inbox and the thread list",
    defaultShortcut: { key: "i", mod: true, shift: true },
    run: toggle,
  });
  app.commands.register({ id: "customize", title: "Inbox: customize thread cards", run: () => openCardEditor() });
});
