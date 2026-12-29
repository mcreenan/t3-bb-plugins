// Calling another plugin. bb has no dependency declaration between plugins, so every call goes through here:
// a missing or disabled peer is an answer ("not installed, here is the install command"), never a crash.
//
// Every plugin here serves the RPC method `version` -> { id, version, contract }. `contract` is the major version
// of its public API (RPC, CLI, realtime channels); a consumer checks it before relying on the rest.

export const MARKETPLACE = "t3-bb-plugins";

/** The structural slice of the SDK this needs, so packages/shared never imports the SDK itself. */
export interface PeerSdk {
  plugins: {
    callRpc<T>(args: { pluginId: string; method: string; input?: unknown; outputSchema: unknown; signal?: AbortSignal }): Promise<T>;
  };
}

export type PeerResult<T> = { ok: true; result: T } | { ok: false; missing: boolean; error: string; install: string };

export function installHint(pluginId: string): string {
  return `bb plugin install ${pluginId}@${MARKETPLACE}`;
}

/** Errors that mean "that plugin is not there (or not running)", as opposed to "it ran and failed". */
export function isMissing(err: unknown): boolean {
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /unknown plugin|not installed|not running|disabled|plugin_not_found|unknown_plugin|404/i.test(text);
}

/** Call `method` on `pluginId`. Never throws. */
export async function callPeer<T>(sdk: PeerSdk, pluginId: string, method: string, input: unknown, outputSchema: unknown, signal?: AbortSignal): Promise<PeerResult<T>> {
  try {
    const result = await sdk.plugins.callRpc<T>({ pluginId, method, input: input as never, outputSchema, signal });
    return { ok: true, result };
  } catch (err) {
    const missing = isMissing(err);
    const why = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      missing,
      error: missing ? `${pluginId} is not installed or not running (${installHint(pluginId)})` : `${pluginId}.${method} failed: ${why}`,
      install: installHint(pluginId),
    };
  }
}

export interface PeerVersion {
  id: string;
  version: string;
  contract: number;
}

/** Is `pluginId` installed, running, and speaking contract `major`? */
export async function peerReady(sdk: PeerSdk, pluginId: string, major: number, versionSchema: unknown): Promise<PeerResult<PeerVersion>> {
  const r = await callPeer<PeerVersion>(sdk, pluginId, "version", null, versionSchema);
  if (!r.ok) return r;
  if (r.result.contract !== major) {
    return { ok: false, missing: false, error: `${pluginId} ${r.result.version} speaks contract ${r.result.contract}, this needs ${major}: update it with bb plugin update ${pluginId}`, install: installHint(pluginId) };
  }
  return r;
}
