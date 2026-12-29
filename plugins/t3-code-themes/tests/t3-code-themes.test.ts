import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync as readPackageFile } from "node:fs";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";
import { CANVASES } from "../backdrops";
import { contrastCss, contrastPercent, contrastStops, TEXT_FLOOR, TEXT_TOKENS } from "../contrast";

const PKG_VERSION: string = JSON.parse(readPackageFile(new URL("../package.json", import.meta.url), "utf8")).version;

test("version answers the id, package version and contract", async () => {
  const { bb, harness } = createFakePluginHost({ pluginId: "t3-code-themes" });
  await plugin(bb);
  assert.deepEqual(await harness.behavior.callRpc("version", null), { id: "t3-code-themes", version: PKG_VERSION, contract: 1 });
  await harness.lifecycle.dispose();
});

test("canvas saves, loads, and rejects bad values", async () => {
  const { bb, harness } = createFakePluginHost({ pluginId: "t3-code-themes" });
  await plugin(bb);
  const call = (method: string, input: unknown) => harness.behavior.callRpc(method as never, input as never) as Promise<any>;
  assert.equal((await call("prefs_get", null)).canvas, "near-black");
  assert.equal((await call("canvas_set", { canvas: "true-black" })).canvas, "true-black");
  assert.equal((await call("prefs_get", null)).canvas, "true-black");
  await assert.rejects(call("canvas_set", { canvas: "black" }));
  assert.notEqual((await harness.behavior.runCli(["canvas", "black"])).exitCode, 0);
  assert.equal((await harness.behavior.runCli(["canvas", "near-black"])).exitCode, 0);
  assert.equal((await harness.behavior.runCli(["canvas"])).stdout, "near-black");
  await harness.lifecycle.dispose();
});

test("a stored removed backdrop loads as its look-alike", async () => {
  const { bb, harness } = createFakePluginHost({ pluginId: "t3-code-themes" });
  await plugin(bb);
  await bb.storage.kv.set("backdrop", "lake");
  assert.equal(((await harness.behavior.callRpc("prefs_get", null)) as { backdrop: string }).backdrop, "peaks");
  assert.equal(await bb.storage.kv.get("backdrop"), "peaks");
  await harness.lifecycle.dispose();
});

test("contrast keeps text at its floor and is continuous at the theme default", () => {
  for (const appearance of ["dark", "light"] as const) {
    for (const canvas of CANVASES) {
      const { mix } = contrastStops(appearance, canvas);
      const floor = appearance === "dark" ? TEXT_FLOOR.dark[canvas] : TEXT_FLOOR.light;
      for (const token of TEXT_TOKENS) {
        for (let contrast = 0; contrast <= 100; contrast++) {
          assert.ok(contrastPercent(mix[token], contrast) >= floor, `${appearance} ${canvas} ${token} at ${contrast}`);
        }
      }
      for (const stops of [...Object.values(mix), ...Object.values(contrastStops(appearance, canvas).alpha)]) {
        assert.ok(Math.abs(contrastPercent(stops, 49) - stops[1]) < 1.2);
        assert.ok(Math.abs(contrastPercent(stops, 51) - stops[1]) < 1.2);
      }
    }
  }
  assert.equal(contrastCss(50, "near-black"), null);
});
