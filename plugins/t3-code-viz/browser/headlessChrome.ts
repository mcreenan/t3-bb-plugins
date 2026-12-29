import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { startPublicProxy } from './publicProxy.js';

export const PAGE_ORIGIN = 'http://bb-page.localhost';
export const PAGE_URL = `${PAGE_ORIGIN}/page.html`;
export interface ConsoleMessage { level: 'log' | 'info' | 'warning' | 'error'; text: string }
export interface Screenshot { screenshot: string; contentHeight: number; capturedHeight: number; consoleMessages: ConsoleMessage[] }
type Json = Record<string, unknown>;

export function requestAllowed(url: string, resourceType: string | undefined, frameId: string | undefined, mainFrameId: string): 'serve' | 'continue' | 'deny' {
  const bare = url.split('#')[0]!;
  if (bare === PAGE_URL) return 'serve';
  // Fetch pauses our origin and all documents. Only subordinate public-site
  // documents may leave it. Every connection also passes through the proxy.
  return resourceType === 'Document' && frameId !== undefined && frameId !== mainFrameId && !bare.startsWith(`${PAGE_ORIGIN}/`) && /^https?:\/\//i.test(bare) ? 'continue' : 'deny';
}

export function chromeArguments(profile: string, proxyPort: number): string[] {
  return ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--block-new-web-contents', '--disable-quic', `--proxy-server=socks5://127.0.0.1:${proxyPort}`, '--proxy-bypass-list=<-loopback>', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', `--user-data-dir=${profile}`, 'about:blank'];
}

class Cdp {
  private nextId = 0;
  private pending = new Map<number, { resolve(value: Json): void; reject(error: Error): void }>();
  private partial = '';
  private failure?: Error;
  private stderr = '';
  private readonly input: Writable;
  onEvent?: (method: string, params: Json, session?: string) => void;
  constructor(readonly child: ChildProcess) {
    this.input = child.stdio[3] as Writable;
    this.input.on('error', error => this.fail(error));
    const output = child.stdio[4] as Readable;
    output.setEncoding('utf8');
    output.on('data', (chunk: string) => {
      this.partial += chunk;
      let end: number;
      while ((end = this.partial.indexOf('\0')) !== -1) {
        const raw = this.partial.slice(0, end);
        this.partial = this.partial.slice(end + 1);
        try {
          const message = JSON.parse(raw) as { id?: number; error?: { message: string }; result?: Json; method?: string; params?: Json; sessionId?: string };
          if (message.id !== undefined) {
            const waiter = this.pending.get(message.id);
            this.pending.delete(message.id);
            if (message.error) waiter?.reject(new Error(message.error.message)); else waiter?.resolve(message.result ?? {});
          } else if (message.method) this.onEvent?.(message.method, message.params ?? {}, message.sessionId);
        } catch (error) { this.fail(error instanceof Error ? error : new Error('Invalid preview browser response.')); }
      }
      if (this.partial.length > 64 * 1024 * 1024) this.fail(new Error('Preview browser response is too large.'));
    });
    output.on('error', error => this.fail(error));
    child.stderr?.on('data', (chunk: Buffer) => { this.stderr = (this.stderr + chunk.toString()).slice(-2048); });
    child.on('error', error => this.fail(error));
    child.on('exit', () => this.fail(new Error(this.stderr.includes('No usable sandbox') || this.stderr.includes('Running as root without --no-sandbox') ? 'Chrome sandbox is unavailable. HTML preview requires a working sandbox.' : 'Preview browser exited unexpectedly.')));
  }
  fail(error: Error): void {
    if (this.failure) return;
    this.failure = error;
    for (const item of this.pending.values()) item.reject(error);
    this.pending.clear();
  }
  send(method: string, params: Json = {}, sessionId?: string): Promise<Json> {
    if (this.failure) return Promise.reject(this.failure);
    const id = ++this.nextId;
    const result = new Promise<Json>((resolve, reject) => this.pending.set(id, { resolve, reject }));
    this.input.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
    return result;
  }
  post(method: string, params: Json, sessionId: string): void { void this.send(method, params, sessionId).catch(() => {}); }
  fulfill(requestId: string, body: string, sessionId: string): void {
    this.post('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Content-Security-Policy', value: 'sandbox allow-scripts allow-forms' }], body }, sessionId);
  }
}

interface PageState {
  mainFrameId: string;
  body: string;
  messages: ConsoleMessage[];
  omitted: number;
  loaded?: { resolve(): void; reject(error: Error): void };
}

function consoleMessage(method: string, params: Json): ConsoleMessage | undefined {
  if (method === 'Runtime.consoleAPICalled') {
    const levels: Record<string, ConsoleMessage['level']> = { log: 'log', debug: 'log', dir: 'log', dirxml: 'log', table: 'log', trace: 'log', info: 'info', warning: 'warning', error: 'error', assert: 'error' };
    const level = levels[String(params.type)];
    const args = params.args as Array<{ value?: unknown; description?: string; type?: string }> | undefined;
    if (level && Array.isArray(args)) return { level, text: args.map(value => typeof value.value === 'string' ? value.value : value.description ?? String(value.value ?? value.type)).join(' ') };
  }
  if (method === 'Runtime.exceptionThrown') {
    const details = params.exceptionDetails as { text?: string; exception?: { description?: string } } | undefined;
    if (details) return { level: 'error', text: details.exception?.description ?? details.text ?? 'Uncaught page exception.' };
  }
  if (method === 'Log.entryAdded') {
    const entry = params.entry as { level?: string; text?: string; url?: string } | undefined;
    if (entry?.level === 'error' || entry?.level === 'warning') return { level: entry.level, text: `${entry.text ?? ''}${entry.url ? ` ${entry.url}` : ''}` };
  }
  return undefined;
}

async function withBrowser<T>(executable: string, html: string, appearance: 'light' | 'dark', signal: AbortSignal, use: (open: (width: number) => Promise<{ height: number; screenshot(height: number): Promise<string>; messages(): ConsoleMessage[]; close(): Promise<void> }>) => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-html-preview-'));
  const proxy = await startPublicProxy().catch(async error => { await fs.rm(directory, { recursive: true, force: true }); throw error; });
  const child = spawn(executable, chromeArguments(path.join(directory, 'profile'), proxy.port), { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
  const cdp = new Cdp(child);
  const pages = new Map<string, PageState>();
  const abort = () => {
    const error = signal.reason instanceof Error ? signal.reason : new Error('HTML preview stopped.');
    cdp.fail(error);
    for (const page of pages.values()) page.loaded?.reject(error);
  };
  signal.addEventListener('abort', abort, { once: true });
  cdp.onEvent = (method, params, session) => {
    const page = session ? pages.get(session) : undefined;
    if (!page || !session) return;
    if (method === 'Page.loadEventFired') page.loaded?.resolve();
    if (method === 'Page.javascriptDialogOpening') cdp.post('Page.handleJavaScriptDialog', { accept: false }, session);
    if (method === 'Fetch.requestPaused') {
      const request = params.request as { url: string };
      const decision = requestAllowed(request.url, params.resourceType as string | undefined, params.frameId as string | undefined, page.mainFrameId);
      if (decision === 'serve') cdp.fulfill(String(params.requestId), page.body, session);
      else if (decision === 'continue') cdp.post('Fetch.continueRequest', { requestId: params.requestId }, session);
      else cdp.post('Fetch.failRequest', { requestId: params.requestId, errorReason: 'AccessDenied' }, session);
    }
    if (method === 'Page.frameNavigated') {
      const frame = params.frame as { id?: string; url?: string };
      if (frame.id === page.mainFrameId && frame.url && frame.url !== 'about:blank' && frame.url.split('#')[0] !== PAGE_URL) {
        const error = new Error('Preview page attempted to leave its isolated origin.');
        cdp.fail(error);
        page.loaded?.reject(error);
      }
    }
    const message = consoleMessage(method, params);
    if (message) {
      if (page.messages.length >= 20) page.omitted++;
      else page.messages.push({ level: message.level, text: message.text.replaceAll(PAGE_URL, 'page.html').slice(0, 500) });
    }
  };
  const body = Buffer.from(html).toString('base64');
  const open = async (width: number) => {
    signal.throwIfAborted();
    const target = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const targetId = String(target.targetId);
    const attached = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const session = String(attached.sessionId);
    const page: PageState = { mainFrameId: targetId, body, messages: [], omitted: 0 };
    pages.set(session, page);
    await cdp.send('Page.enable', {}, session);
    await cdp.send('Runtime.enable', {}, session);
    await cdp.send('Log.enable', {}, session);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection;', runImmediately: true }, session);
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: `${PAGE_ORIGIN}/*` }, { urlPattern: '*', resourceType: 'Document' }] }, session);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }, session);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: appearance }] }, session);
    const loaded = new Promise<void>((resolve, reject) => { page.loaded = { resolve, reject }; });
    // Attach immediately so a rejected navigation does not leave an unhandled promise.
    void loaded.catch(() => {});
    const navigation = await cdp.send('Page.navigate', { url: PAGE_URL }, session);
    if (navigation.errorText) throw new Error('Preview page could not load.');
    await loaded;
    await cdp.send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))))', awaitPromise: true }, session);
    const measured = await cdp.send('Runtime.evaluate', { expression: '(() => { const root = document.documentElement; return root.scrollHeight > root.clientHeight ? root.scrollHeight : root.getBoundingClientRect().height; })()', returnByValue: true }, session);
    const value = (measured.result as { value?: unknown } | undefined)?.value;
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Preview page returned an invalid height.');
    return {
      height: Math.max(0, Math.ceil(value)),
      screenshot: async (height: number): Promise<string> => {
        const result = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } }, session);
        if (typeof result.data !== 'string') throw new Error('Preview browser returned no screenshot.');
        return result.data;
      },
      messages: () => [...page.messages, ...(page.omitted ? [{ level: 'warning' as const, text: `${page.omitted} more console messages were omitted.` }] : [])],
      close: async () => { await cdp.send('Target.closeTarget', { targetId }).catch(() => {}); pages.delete(session); },
    };
  };
  try {
    if (signal.aborted) abort();
    return await use(open);
  } finally {
    signal.removeEventListener('abort', abort);
    cdp.fail(new Error('Preview browser closed.'));
    if (child.pid) {
      const exited = new Promise<void>(resolve => { if (child.exitCode !== null || child.signalCode !== null) resolve(); else child.once('exit', () => resolve()); });
      try { if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { child.kill('SIGKILL'); }
      await exited;
    }
    await proxy.close();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

export async function captureHtml(executable: string, html: string, width: number, appearance: 'light' | 'dark', signal: AbortSignal): Promise<Screenshot> {
  return withBrowser(executable, html, appearance, signal, async open => {
    const page = await open(width);
    const capturedHeight = Math.max(1, Math.min(page.height, 4000));
    return { screenshot: await page.screenshot(capturedHeight), contentHeight: page.height, capturedHeight, consoleMessages: page.messages() };
  });
}

export async function measureHtml(executable: string, html: string, widths: readonly number[], heightCap: number, signal: AbortSignal): Promise<Array<[number, number]>> {
  return withBrowser(executable, html, 'dark', signal, async open => {
    const heights: Array<[number, number]> = [];
    for (const width of widths) {
      const page = await open(width);
      heights.push([width, Math.min(heightCap, page.height)]);
      await page.close();
    }
    return heights;
  });
}
