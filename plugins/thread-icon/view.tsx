import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";
import { COLORS, ICONS_CHANGED, type ProjectIconState } from "./icons";
import { GLYPHS } from "./glyphs";

/** Icon state for the given projects, or for every project when null. */
export function useIconStates(projectIds: readonly string[] | null) {
  const rpc = useRpc<typeof rpcContract>();
  const key = projectIds === null ? null : [...new Set(projectIds)].sort().join("\n");
  const [states, setStates] = useState<ProjectIconState[] | null>(null);
  const refetch = useCallback(() => {
    if (key === "") return;
    rpc
      .call("icons_state", { projectIds: key === null ? null : key.split("\n") })
      .then((result) => setStates(result.projects), () => {});
  }, [rpc, key]);
  useEffect(refetch, [refetch]);
  useRealtime(ICONS_CHANGED, refetch);
  return { rpc, states, refetch };
}

function letterColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) | 0;
  return COLORS[Math.abs(hash) % COLORS.length]!;
}

export function ProjectIconView({ state, size }: { state: ProjectIconState; size: number }) {
  const icon = state.override ?? state.discovered;
  const box = { width: size, height: size, flexShrink: 0 } as const;
  if (icon?.kind === "image") {
    return (
      <img
        src={icon.src}
        alt=""
        draggable={false}
        style={{ ...box, objectFit: "contain", borderRadius: Math.round(size / 6) }}
      />
    );
  }
  if (icon?.kind === "emoji") {
    return (
      <span
        aria-hidden
        style={{
          ...box,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: Math.round(size * 0.85),
          lineHeight: 1,
        }}
      >
        {icon.emoji}
      </span>
    );
  }
  if (icon?.kind === "glyph") {
    const Glyph = GLYPHS[icon.name];
    return <Glyph aria-hidden color={icon.color} size={size} strokeWidth={2.25} style={box} />;
  }
  const letter = Array.from(state.name.trim())[0]?.toUpperCase() ?? "?";
  return (
    <span
      aria-hidden
      style={{
        ...box,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: Math.round(size / 4),
        background: letterColor(state.name),
        color: "#fff",
        fontSize: Math.round(size * 0.62),
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {letter}
    </span>
  );
}

// Which project's picker is open from the sidebar or the command palette.
let pickerProjectId: string | null = null;
const pickerListeners = new Set<() => void>();

export function openIconPicker(projectId: string | null) {
  pickerProjectId = projectId;
  pickerListeners.forEach((listener) => listener());
}

export function useIconPickerProjectId(): string | null {
  return useSyncExternalStore(
    (listener) => {
      pickerListeners.add(listener);
      return () => void pickerListeners.delete(listener);
    },
    () => pickerProjectId,
  );
}
