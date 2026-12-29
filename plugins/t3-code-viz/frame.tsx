import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { knownHeight, rememberHeight } from "./heights.js";
import { DEFAULT_HEIGHT, composePage, frameHeight, heightFollower, readFrameMessage, type RenderPage } from "./shared.js";
import { hostFontCss, hostTheme } from "./theme.js";

const REVEAL_TIMEOUT_MS = 5000;

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

/**
 * One iframe serves the reply and the full-screen view. Moving an iframe in the document reloads
 * it, so full screen opens the dialog around it in place, and the page keeps its state.
 */
export function HtmlFrame({ id, page }: { id: string; page: RenderPage | undefined }) {
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const navigate = useBbNavigate();
  const [html, setHtml] = useState<string>();
  const [appearance, setAppearance] = useState(() => hostTheme().appearance);
  const [width, setWidth] = useState(728);
  const [height, setHeight] = useState<number>();
  const [openHeight, setOpenHeight] = useState<number>();
  const [timedOut, setTimedOut] = useState(false);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const title = page?.title ?? "HTML page";

  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!page) return;
    let cancelled = false;
    void hostFontCss().then((fontCss) => {
      if (!cancelled) setHtml(composePage(page.html, hostTheme(), { ownColors: page.ownColors, fontCss }));
    });
    return () => { cancelled = true; };
  }, [page]);

  useEffect(() => {
    let frame = 0;
    const send = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const theme = hostTheme();
        setAppearance(theme.appearance);
        iframe.current?.contentWindow?.postMessage({ type: "t3-html/theme", ...theme }, "*");
      });
    };
    const observer = new MutationObserver(send);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  // Each view has its own width, so each follows its own heights.
  const follow = useMemo(() => heightFollower(), [open]);

  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      const frame = iframe.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const message = readFrameMessage(event.data);
      if (message?.type === "t3-html/size") {
        if (open) { setOpenHeight(follow(message.height, performance.now())); return; }
        // A size still on its way from the full-screen width would make the thread jump.
        if (Math.abs(message.width - (container.current?.clientWidth ?? message.width)) > 1) return;
        const next = follow(message.height, performance.now());
        setHeight(next);
        rememberHeight(id, message.width, next);
      } else if (message?.type === "t3-html/escape") {
        setOpen(false);
      } else if (message?.type === "t3-html/link" && document.hasFocus() && document.activeElement === frame && navigator.userActivation?.isActive) {
        navigate.openUrl(message.url);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [id, navigate, open, follow]);

  useEffect(() => {
    if (!html) return;
    const timer = setTimeout(() => setTimedOut(true), REVEAL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [html]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
    if (!open) { setOpenHeight(undefined); setZoom(1); }
  }, [open]);

  const inlineHeight = height ?? knownHeight(id, width) ?? (page ? frameHeight(page, width) : DEFAULT_HEIGHT);
  const shown = height !== undefined || timedOut;

  return <div ref={container} className="t3-html" style={{ height: inlineHeight }}>
    <dialog
      ref={dialog}
      className="t3-html-dialog"
      role={open ? "dialog" : "presentation"}
      aria-label={open ? title : undefined}
      onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
      onKeyDown={(event) => { if (open) event.stopPropagation(); }}
    >
      <div className="t3-html-card">
        {open && <button type="button" className="t3-html-control t3-html-close" aria-label="Close" onClick={() => setOpen(false)}><Icon path="M18 6 6 18M6 6l12 12" /></button>}
        <div className="t3-html-scroller">
          <div style={{ zoom: open ? zoom : 1, height: open ? openHeight ?? inlineHeight : inlineHeight }}>
            {html && <iframe
              ref={iframe}
              title={title}
              srcDoc={html}
              sandbox="allow-scripts allow-forms"
              style={{ colorScheme: appearance, opacity: shown ? 1 : 0 }}
            />}
          </div>
        </div>
        {open && <div className="t3-html-footer">
          <span>{title}</span>
          <button type="button" className="t3-html-control" aria-label="Zoom out" disabled={zoom === 0.5} onClick={() => setZoom(zoom - 0.25)}><Icon path="M5 12h14" /></button>
          <button type="button" className="t3-html-control" aria-label="Reset zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="t3-html-control" aria-label="Zoom in" disabled={zoom === 2} onClick={() => setZoom(zoom + 0.25)}><Icon path="M5 12h14M12 5v14" /></button>
        </div>}
      </div>
    </dialog>
    {html && <button type="button" className="t3-html-open" aria-label="Open full screen" title="Open full screen" onClick={() => setOpen(true)}><Icon path="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></button>}
  </div>;
}
