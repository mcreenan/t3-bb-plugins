import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import {
  BACKDROP_IDS,
  CANVASES,
  DEFAULT_BACKDROP,
  DEFAULT_CANVAS,
  DEFAULT_CONTRAST,
  DEFAULT_PROVIDER_ICON,
  PREFS_CHANGED,
  RETIRED_BACKDROPS,
} from "./backdrops";
import { packageVersion } from "./src/shared/util";

export const ID = "t3-code-themes";
export const CONTRACT = 1;
const VERSION: string = packageVersion(import.meta.url);

const backdropSchema = z.enum(BACKDROP_IDS);
const contrastSchema = z.number().int().min(0).max(100);
const providerIconSchema = z.boolean();
const canvasSchema = z.enum(CANVASES);
const prefsSchema = z.object({
  backdrop: backdropSchema,
  contrast: contrastSchema,
  providerIcon: providerIconSchema,
  canvas: canvasSchema,
});
type Prefs = z.infer<typeof prefsSchema>;

export const rpcContract = defineRpcContract({
  version: { input: z.null(), output: z.object({ id: z.string(), version: z.string(), contract: z.number() }) },
  prefs_get: { input: z.null(), output: prefsSchema },
  backdrop_set: { input: z.object({ backdrop: backdropSchema }), output: prefsSchema },
  contrast_set: { input: z.object({ contrast: contrastSchema }), output: prefsSchema },
  provider_icon_set: { input: z.object({ providerIcon: providerIconSchema }), output: prefsSchema },
  canvas_set: { input: z.object({ canvas: canvasSchema }), output: prefsSchema },
});

export default async function plugin(bb: BbPluginApi) {
  // Kept in plugin storage rather than bb.settings so Settings shows only the
  // plugin's own controls, not redundant host-rendered fields.
  async function getPrefs(): Promise<Prefs> {
    const stored = await bb.storage.kv.get("backdrop");
    const retired = typeof stored === "string" ? RETIRED_BACKDROPS[stored] : undefined;
    if (retired) await bb.storage.kv.set("backdrop", retired);
    const backdrop = backdropSchema.safeParse(retired ?? stored);
    const contrast = contrastSchema.safeParse(await bb.storage.kv.get("contrast"));
    const providerIcon = providerIconSchema.safeParse(await bb.storage.kv.get("providerIcon"));
    const canvas = canvasSchema.safeParse(await bb.storage.kv.get("canvas"));
    return {
      backdrop: backdrop.success ? backdrop.data : DEFAULT_BACKDROP,
      contrast: contrast.success ? contrast.data : DEFAULT_CONTRAST,
      providerIcon: providerIcon.success ? providerIcon.data : DEFAULT_PROVIDER_ICON,
      canvas: canvas.success ? canvas.data : DEFAULT_CANVAS,
    };
  }
  async function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): Promise<Prefs> {
    await bb.storage.kv.set(key, value);
    const prefs = await getPrefs();
    bb.realtime.publish(PREFS_CHANGED, prefs);
    return prefs;
  }

  bb.rpc.register(rpcContract, {
    version: () => ({ id: ID, version: VERSION, contract: CONTRACT }),
    prefs_get: () => getPrefs(),
    backdrop_set: ({ backdrop }) => setPref("backdrop", backdrop),
    contrast_set: ({ contrast }) => setPref("contrast", contrast),
    provider_icon_set: ({ providerIcon }) => setPref("providerIcon", providerIcon),
    canvas_set: ({ canvas }) => setPref("canvas", canvas),
  });

  const usage = [
    "Usage:",
    `  bb t3-code-themes backdrop [${BACKDROP_IDS.join("|")}]`,
    `  bb t3-code-themes contrast [0-100]   (${DEFAULT_CONTRAST} = theme default)`,
    "  bb t3-code-themes provider-icon [on|off]",
    `  bb t3-code-themes canvas [${CANVASES.join("|")}]`,
  ].join("\n");
  bb.cli.register({
    name: "t3-code-themes",
    summary: "Show or change the sidebar backdrop, UI contrast, thread provider icons, and canvas",
    commands: [
      { name: "backdrop", summary: "Show or set the sidebar backdrop", usage: "bb t3-code-themes backdrop [id]" },
      { name: "contrast", summary: "Show or set UI contrast (0-100)", usage: "bb t3-code-themes contrast [0-100]" },
      { name: "provider-icon", summary: "Show or set whether thread rows show their provider icon", usage: "bb t3-code-themes provider-icon [on|off]" },
      { name: "canvas", summary: "Show or set the canvas: near black or true black", usage: `bb t3-code-themes canvas [${CANVASES.join("|")}]` },
    ],
    async run(argv) {
      const [command, value, ...rest] = argv;
      if (
        rest.length > 0 ||
        (command !== "backdrop" && command !== "contrast" && command !== "provider-icon" && command !== "canvas")
      ) {
        return { exitCode: 1, stderr: usage };
      }
      if (value === undefined) {
        const prefs = await getPrefs();
        if (command === "provider-icon") return { exitCode: 0, stdout: prefs.providerIcon ? "on" : "off" };
        return { exitCode: 0, stdout: String(prefs[command]) };
      }
      const invalid = { exitCode: 1, stderr: `Invalid ${command} "${value}".\n${usage}` };
      if (command === "provider-icon") {
        if (value !== "on" && value !== "off") return invalid;
        await setPref("providerIcon", value === "on");
      } else if (command === "canvas") {
        const parsed = canvasSchema.safeParse(value);
        if (!parsed.success) return invalid;
        await setPref("canvas", parsed.data);
      } else if (command === "backdrop") {
        const parsed = backdropSchema.safeParse(value);
        if (!parsed.success) return invalid;
        await setPref("backdrop", parsed.data);
      } else {
        const parsed = contrastSchema.safeParse(Number(value));
        if (!parsed.success) return invalid;
        await setPref("contrast", parsed.data);
      }
      return { exitCode: 0, stdout: `${command} set to ${value}` };
    },
  });

  // A skin should look like one right after install: switch to the palette.
  // It stays user-changeable in Settings → Appearance.
  bb.onInstall(async () => {
    await bb.sdk.theme.set(`plugin:${bb.pluginId}:t3code-nightly`);
  });
}
