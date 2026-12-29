import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The plugin's version from its package.json, for RPC `version`. Walks up from the module: a git install runs the
 * prebuilt dist/server.js, whose dist/package.json is only {"type":"module"}, so the version is one folder up (a path
 * install runs server.ts beside the real package.json). "dev" when none is found. */
export function packageVersion(moduleUrl: string): string {
  let dir = dirname(fileURLToPath(moduleUrl));
  for (let i = 0; i < 4; i++) {
    try {
      const v = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version;
      if (typeof v === "string" && v) return v;
    } catch {
      // no package.json here, or not JSON: keep walking up
    }
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return "dev";
}
