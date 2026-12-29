import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";

const PKG_VERSION: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test("the plugin answers version", async () => {
  const { bb, harness } = createFakePluginHost({ pluginId: "thread-icon" });
  await plugin(bb);
  assert.deepEqual(await harness.behavior.callRpc("version", null), { id: "thread-icon", version: PKG_VERSION, contract: 1 });
  await harness.lifecycle.dispose();
});
