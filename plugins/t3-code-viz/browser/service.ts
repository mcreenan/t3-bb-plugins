import { PreviewBrowser } from './PreviewBrowser.js';
import { captureHtml, measureHtml, type Screenshot } from './headlessChrome.js';
import { MAX_HEIGHT, composePage, defaultTheme } from '../shared.js';

export type { ConsoleMessage, Screenshot } from './headlessChrome.js';

export class BrowserService {
  private readonly browser: PreviewBrowser;
  private readonly controller = new AbortController();
  private readonly running = new Set<Promise<unknown>>();
  private tail: Promise<unknown> = Promise.resolve();
  constructor(dataDir: string) { this.browser = new PreviewBrowser(dataDir); }
  private run<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
    const pending = this.tail.catch(() => {}).then(() => { signal.throwIfAborted(); return operation(); });
    this.tail = pending;
    this.running.add(pending);
    void pending.finally(() => this.running.delete(pending)).catch(() => {});
    return new Promise<T>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true });
      pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
  }
  async preview(html: string, ownColors: boolean, width = 728, appearance: 'light' | 'dark' = 'dark', signal?: AbortSignal): Promise<Screenshot & { width: number }> {
    const waiting = AbortSignal.any([this.controller.signal, ...(signal ? [signal] : [])]);
    const executable = await this.browser.executable(waiting);
    const viewport = Math.min(1600, Math.max(240, Math.round(width)));
    if (!Number.isFinite(viewport)) throw new Error('Preview width must be finite.');
    return this.run(async () => {
      const active = AbortSignal.any([waiting, AbortSignal.timeout(20_000)]);
      return { ...await captureHtml(executable, composePage(html, defaultTheme(appearance), { ownColors }), viewport, appearance, active), width: viewport };
    }, waiting);
  }
  async measure(html: string, ownColors: boolean, widths: readonly number[], signal?: AbortSignal): Promise<Array<[number, number]> | undefined> {
    const executable = await this.browser.installed();
    if (!executable) return undefined;
    if (widths.length > 24 || widths.some(width => !Number.isInteger(width) || width < 240 || width > 1600)) throw new Error('Invalid HTML measurement dimensions.');
    const waiting = AbortSignal.any([this.controller.signal, ...(signal ? [signal] : [])]);
    try {
      const active = AbortSignal.any([waiting, AbortSignal.timeout(6000)]);
      return await this.run(() => measureHtml(executable, composePage(html, defaultTheme('dark'), { ownColors }), widths, MAX_HEIGHT, active), active);
    } catch (error) { if (waiting.aborted) throw error; return undefined; }
  }
  async dispose(): Promise<void> {
    this.controller.abort(new Error('HTML browser service stopped.'));
    await Promise.allSettled([...this.running, this.browser.dispose()]);
  }
}
