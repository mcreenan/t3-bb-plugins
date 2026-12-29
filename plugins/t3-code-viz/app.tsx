import { useEffect, useState } from "react";
import { definePluginApp, useRpc, type PluginMessageDirectiveProps } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server.js";
import { HtmlFrame } from "./frame.js";
import type { RenderPage } from "./shared.js";
import "./app.css";

// A published page never changes. Keeping a few lets one that scrolls back into view draw at once.
const pages = new Map<string, RenderPage>();

function Page({ threadId, id }: { threadId: string; id: string }) {
  const rpc = useRpc<typeof rpcContract>();
  const key = `${threadId}/${id}`;
  const [page, setPage] = useState(() => pages.get(key));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (page) return;
    let cancelled = false;
    rpc.call("render_get", { threadId, id }).then(
      (loaded) => {
        pages.set(key, loaded);
        if (pages.size > 20) pages.delete(pages.keys().next().value!);
        if (!cancelled) setPage(loaded);
      },
      () => { if (!cancelled) setFailed(true); },
    );
    return () => { cancelled = true; };
  }, [threadId, id, key, page, rpc]);
  if (failed) return <p role="alert" className="t3-html-notice">This HTML page is not available.</p>;
  return <HtmlFrame id={id} page={page} />;
}

function Directive({ attributes, message }: PluginMessageDirectiveProps) {
  const id = attributes.id;
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return <p role="alert" className="t3-html-notice">No HTML page is selected.</p>;
  }
  return <Page key={`${message.threadId}/${id}`} threadId={message.threadId} id={id} />;
}

export default definePluginApp((app) => {
  app.slots.messageDirective({ id: "t3-html", component: Directive });
});
