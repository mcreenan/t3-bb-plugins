// Thread Icon frontend: draws each thread's project icon at the start of its
// sidebar row and in the project picker, and adds a settings section to
// override icons per project.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { definePluginApp, experimental_useSidebarThreads } from "@get-bb/plugin-sdk/app";
import { IconSettings, ProjectIconPicker } from "./settings";
import { ProjectIconView, openIconPicker, useIconPickerProjectId, useIconStates } from "./view";

const SLOT_ATTR = "data-thread-icon-slot";

interface RowSlot {
  threadId: string;
  element: HTMLElement;
}

// bb's row is `<a data-sidebar-thread-id>` followed by the span that holds
// the provider mark and title. Keep one slot span at the front of that span.
// Like bb's provider mark, the slot takes pointer events: a click still opens
// the thread, and a right-click calls onContextMenu instead of bb's row menu.
function useRowSlots(onContextMenu: (threadId: string) => void): readonly RowSlot[] {
  const [slots, setSlots] = useState<RowSlot[]>([]);
  const onContextMenuRef = useRef(onContextMenu);
  onContextMenuRef.current = onContextMenu;
  useEffect(() => {
    const anchorOf = (slot: HTMLElement) => slot.parentElement?.previousElementSibling as HTMLElement | null;
    // Native listeners, so stopPropagation keeps the event from reaching bb's
    // React root and opening its own menu.
    const handleClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      anchorOf(event.currentTarget as HTMLElement)?.dispatchEvent(new MouseEvent("click", event));
    };
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const threadId = anchorOf(event.currentTarget as HTMLElement)?.dataset.sidebarThreadId;
      if (threadId !== undefined) onContextMenuRef.current(threadId);
    };
    let frame = 0;
    const sync = () => {
      frame = 0;
      const next: RowSlot[] = [];
      for (const anchor of document.querySelectorAll<HTMLElement>("a[data-sidebar-thread-id]")) {
        const row = anchor.nextElementSibling;
        const threadId = anchor.dataset.sidebarThreadId;
        if (!(row instanceof HTMLElement) || threadId === undefined) continue;
        let slot = row.firstElementChild;
        if (!(slot instanceof HTMLElement) || !slot.hasAttribute(SLOT_ATTR)) {
          slot = document.createElement("span");
          slot.setAttribute(SLOT_ATTR, "");
          Object.assign((slot as HTMLElement).style, {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "16px",
            height: "16px",
            flexShrink: "0",
            marginRight: "6px",
            position: "relative",
            zIndex: "31",
            pointerEvents: "auto",
            cursor: "pointer",
          });
          (slot as HTMLElement).title = "Right-click to change the project icon";
          slot.addEventListener("click", handleClick as EventListener);
          slot.addEventListener("contextmenu", handleContextMenu as EventListener);
          row.prepend(slot);
        }
        next.push({ threadId, element: slot as HTMLElement });
      }
      setSlots((current) =>
        current.length === next.length &&
        current.every((slot, i) => slot.element === next[i]!.element && slot.threadId === next[i]!.threadId)
          ? current
          : next,
      );
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(sync);
    };
    // The observer sees every DOM change in bb, including streaming agent output.
    // Only changes to thread rows, their anchors, or our slots need a sync.
    const ROW_ANCHOR = "a[data-sidebar-thread-id]";
    const isRow = (node: Node) => node instanceof Element && !!node.previousElementSibling?.matches(ROW_ANCHOR);
    const touchesRows = (node: Node) =>
      node instanceof Element &&
      (node.matches(ROW_ANCHOR) || node.hasAttribute(SLOT_ATTR) || isRow(node) || node.querySelector(ROW_ANCHOR) !== null);
    const relevant = (records: MutationRecord[]) =>
      records.some(
        (record) =>
          record.type === "attributes" ||
          isRow(record.target) ||
          [...record.addedNodes].some(touchesRows) ||
          [...record.removedNodes].some(touchesRows),
      );
    sync();
    const observer = new MutationObserver((records) => {
      if (frame === 0 && relevant(records)) schedule();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-sidebar-thread-id"],
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.querySelectorAll(`[${SLOT_ATTR}]`).forEach((node) => node.remove());
    };
  }, []);
  return slots;
}

const PICKER_SLOT_ATTR = "data-thread-icon-picker-slot";
// bb's project picker: the button under the prompt box, and one item per project in its menu.
const PROJECT_CONTROL = "button[data-promptbox-project-control]";
const PROJECT_ITEM = '[cmdk-item][data-value^="proj_"]';
// A slot sits before bb's folder icon and takes its place once it holds a project icon.
const PICKER_SLOT_CSS = `
[${PICKER_SLOT_ATTR}] { display: inline-flex; flex-shrink: 0; }
[${PICKER_SLOT_ATTR}]:empty { display: none; }
[${PICKER_SLOT_ATTR}]:not(:empty) + [data-icon-root] { display: none; }
`;

interface PickerSlot {
  /** The button shows only the project's name; a menu item carries its id. */
  project: { name: string } | { id: string };
  size: number;
  element: HTMLElement;
}

function usePickerSlots(): readonly PickerSlot[] {
  const [slots, setSlots] = useState<PickerSlot[]>([]);
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      frame = 0;
      const next: PickerSlot[] = [];
      for (const host of document.querySelectorAll<HTMLElement>(`${PROJECT_CONTROL}, ${PROJECT_ITEM}`)) {
        const folder = host.querySelector("[data-icon-root]");
        if (folder === null) continue;
        let slot = folder.previousElementSibling;
        if (!(slot instanceof HTMLElement) || !slot.hasAttribute(PICKER_SLOT_ATTR)) {
          slot = document.createElement("span");
          slot.setAttribute(PICKER_SLOT_ATTR, "");
          folder.before(slot);
        }
        const element = slot as HTMLElement;
        if (host.matches(PROJECT_CONTROL)) {
          const name = host.querySelector("[data-promptbox-full-label]")?.textContent ?? "";
          next.push({ project: { name }, size: 14, element });
        } else {
          next.push({ project: { id: host.dataset.value! }, size: 16, element });
        }
      }
      setSlots((current) =>
        current.length === next.length &&
        current.every(
          (slot, i) =>
            slot.element === next[i]!.element &&
            JSON.stringify(slot.project) === JSON.stringify(next[i]!.project),
        )
          ? current
          : next,
      );
    };
    // The button's aria-label changes with the picked project. Menu items come and go as the menu opens.
    const HOSTS = `${PROJECT_CONTROL}, [cmdk-item]`;
    const touchesPicker = (node: Node) =>
      node instanceof Element && (node.matches(HOSTS) || node.querySelector(HOSTS) !== null);
    sync();
    const observer = new MutationObserver((records) => {
      if (
        frame === 0 &&
        records.some((record) =>
          record.type === "attributes"
            ? (record.target as Element).matches(PROJECT_CONTROL)
            : [...record.addedNodes, ...record.removedNodes].some(touchesPicker),
        )
      ) {
        frame = requestAnimationFrame(sync);
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-label"],
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.querySelectorAll(`[${PICKER_SLOT_ATTR}]`).forEach((node) => node.remove());
    };
  }, []);
  return slots;
}

function SidebarThreadIcons() {
  const { threads } = experimental_useSidebarThreads();
  const projectOf = useMemo(
    () => new Map(threads.map((thread) => [thread.id, thread.projectId])),
    [threads],
  );
  // Every project, because the picker lists projects that have no thread in the sidebar.
  const { states } = useIconStates(null);
  const stateOf = useMemo(
    () => new Map((states ?? []).map((state) => [state.projectId, state])),
    [states],
  );
  const pickerSlots = usePickerSlots();
  const slots = useRowSlots((threadId) => {
    const projectId = projectOf.get(threadId);
    if (projectId !== undefined) openIconPicker(projectId);
  });
  const pickerProjectId = useIconPickerProjectId();
  return (
    <>
      {slots.map(({ threadId, element }, index) => {
        const state = stateOf.get(projectOf.get(threadId) ?? "");
        return state === undefined
          ? null
          : createPortal(<ProjectIconView state={state} size={16} />, element, `${threadId}:${index}`);
      })}
      <style>{PICKER_SLOT_CSS}</style>
      {pickerSlots.map(({ project, size, element }, index) => {
        const state =
          "id" in project ? stateOf.get(project.id) : states?.find((state) => state.name === project.name);
        return state === undefined
          ? null
          : createPortal(<ProjectIconView state={state} size={size} />, element, `picker:${index}`);
      })}
      {pickerProjectId === null ? null : (
        <ProjectIconPicker key={pickerProjectId} projectId={pickerProjectId} onClose={() => openIconPicker(null)} />
      )}
    </>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "sidebar-thread-icons", component: SidebarThreadIcons });
  app.commands.register({
    id: "change-project-icon",
    title: "Change project icon",
    isAvailable: ({ projectId }) => projectId !== null,
    run: ({ projectId }) => {
      if (projectId !== null) openIconPicker(projectId);
    },
  });
  app.slots.settingsSection({
    id: "project-icons",
    title: "Project icons",
    description:
      "Each thread shows its project's icon. By default the plugin looks for a favicon or logo in the project's repository. Pick a custom icon here to override it.",
    component: IconSettings,
  });
});
