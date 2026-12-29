// Thread Icon backend: finds a project icon in the repo, stores per-project
// overrides, and serves both to the app over RPC.
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import {
  ICONS_CHANGED,
  MAX_IMAGE_BYTES,
  iconSchema,
  projectIconStateSchema,
  type ProjectIcon,
} from "./icons";
import { packageVersion } from "./src/shared/util";

export const ID = "thread-icon";
export const CONTRACT = 1;
const VERSION: string = packageVersion(import.meta.url);

export const rpcContract = defineRpcContract({
  version: {
    input: z.null(),
    output: z.object({ id: z.string(), version: z.string(), contract: z.number() }),
  },
  icons_state: {
    input: z.object({ projectIds: z.array(z.string()).max(500).nullable() }),
    output: z.object({ projects: z.array(projectIconStateSchema) }),
  },
  icon_set_override: {
    input: z.object({ projectId: z.string(), icon: iconSchema.nullable() }),
    output: z.null(),
  },
  icon_rediscover: {
    input: z.object({ projectId: z.string() }),
    output: z.null(),
  },
});

// Checked in order; the first readable image wins.
const ROOTS = ["", "public/", "static/", "assets/", "src/", "app/", "src/app/", "web/public/", "resources/", "build/", ".github/", "docs/"];
const NAMES = ["favicon.svg", "favicon.png", "favicon.ico", "icon.svg", "icon.png", "logo.svg", "logo.png", "apple-touch-icon.png"];
const CANDIDATES = ROOTS.flatMap((root) => NAMES.map((name) => root + name));
// Fuzzy fallbacks for monorepos (apps/web/public/favicon.ico and the like).
const FALLBACK_QUERIES = ["favicon", "logo"];

const MIME_BY_EXT: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  ico: "image/x-icon",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

function mimeFor(path: string): string | undefined {
  return MIME_BY_EXT[path.split(".").pop()?.toLowerCase() ?? ""];
}

interface Discovery {
  icon: ProjectIcon | null;
  path: string | null;
  checkedAt: string;
}

export default async function plugin(bb: BbPluginApi) {
  const overrideKey = (projectId: string) => `override:${projectId}`;
  const discoveryKey = (projectId: string) => `discovered:${projectId}`;

  async function readImage(projectId: string, path: string, environmentId?: string) {
    const mime = mimeFor(path);
    if (mime === undefined) return null;
    try {
      const file = await bb.sdk.projects.fileContent(
        environmentId === undefined ? { projectId, path } : { projectId, path, environmentId },
      );
      if (file.sizeBytes === 0 || file.sizeBytes > MAX_IMAGE_BYTES) return null;
      let bytes = Buffer.from(file.content, file.contentEncoding);
      // Mask-style SVGs (bb plugin icons, many logos) paint with currentColor
      // or no fill at all, which is black inside an <img>; a mid gray reads in
      // both themes. Paths with their own fill keep it.
      if (mime === "image/svg+xml") {
        let svg = bytes.toString("utf8").replaceAll("currentColor", "#8b8b8b");
        svg = svg.replace(/<svg\b(?![^>]*\sfill=)/, '<svg fill="#8b8b8b"');
        bytes = Buffer.from(svg, "utf8");
      }
      const base64 = bytes.toString("base64");
      return { kind: "image", src: `data:${mime};base64,${base64}` } satisfies ProjectIcon;
    } catch {
      return null;
    }
  }

  async function findIcon(projectId: string, environmentId?: string) {
    const hits = await Promise.all(
      CANDIDATES.map((path) => readImage(projectId, path, environmentId)),
    );
    const index = hits.findIndex((hit) => hit !== null);
    if (index !== -1) return { icon: hits[index]!, path: CANDIDATES[index]! };

    for (const query of FALLBACK_QUERIES) {
      const routing = environmentId === undefined ? {} : { environmentId };
      const found = await bb.sdk.projects
        .files({ projectId, query, limit: "50", ...routing })
        .catch(() => null);
      const paths = (found?.files ?? [])
        .map((file) => file.path)
        .filter((path) => mimeFor(path) !== undefined && path.split("/").pop()!.toLowerCase().startsWith(query))
        .sort((a, b) => a.split("/").length - b.split("/").length || a.length - b.length);
      for (const path of paths.slice(0, 5)) {
        const icon = await readImage(projectId, path, environmentId);
        if (icon !== null) return { icon, path };
      }
    }
    return { icon: null, path: null };
  }

  const inFlight = new Map<string, Promise<Discovery>>();

  function discover(projectId: string, environmentId?: string): Promise<Discovery> {
    const running = inFlight.get(projectId);
    if (running !== undefined) return running;
    const task = (async () => {
      const previous = await bb.storage.kv.get<Discovery>(discoveryKey(projectId));
      const { icon, path } = await findIcon(projectId, environmentId);
      const next: Discovery = { icon, path, checkedAt: new Date().toISOString() };
      await bb.storage.kv.set(discoveryKey(projectId), next);
      if (previous?.path !== path || JSON.stringify(previous?.icon) !== JSON.stringify(icon)) {
        bb.realtime.publish(ICONS_CHANGED, { projectId });
      }
      return next;
    })().finally(() => inFlight.delete(projectId));
    inFlight.set(projectId, task);
    return task;
  }

  async function stateFor(projectId: string, name: string) {
    const override = (await bb.storage.kv.get<ProjectIcon>(overrideKey(projectId))) ?? null;
    const discovery =
      (await bb.storage.kv.get<Discovery>(discoveryKey(projectId))) ?? (await discover(projectId));
    return {
      projectId,
      name,
      override,
      discovered: discovery.icon,
      discoveredPath: discovery.path,
    };
  }

  bb.rpc.register(rpcContract, {
    version: () => ({ id: ID, version: VERSION, contract: CONTRACT }),
    icons_state: async ({ projectIds }) => {
      const projects = await bb.sdk.projects.list({ includePersonal: true });
      const wanted = projectIds === null ? null : new Set(projectIds);
      const selected = projects.filter((project) => wanted === null || wanted.has(project.id));
      return {
        projects: await Promise.all(selected.map((project) => stateFor(project.id, project.name))),
      };
    },
    icon_set_override: async ({ projectId, icon }) => {
      if (icon === null) await bb.storage.kv.delete(overrideKey(projectId));
      else await bb.storage.kv.set(overrideKey(projectId), icon);
      bb.realtime.publish(ICONS_CHANGED, { projectId });
      return null;
    },
    icon_rediscover: async ({ projectId }) => {
      await discover(projectId);
      return null;
    },
  });

  // A new thread may sit on a new checkout or a repo whose icon changed.
  bb.events.on("thread.created", ({ thread }) => {
    discover(thread.projectId, thread.environmentId ?? undefined).catch((error) => {
      bb.log.warn(`icon discovery failed for ${thread.projectId}: ${String(error)}`);
    });
  });
}
