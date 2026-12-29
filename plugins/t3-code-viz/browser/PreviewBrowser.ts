import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import yauzl from 'yauzl';

const VERSION = '154.0.8037.92';
const ARCHIVES = {
  linux64: { bytes: 120_477_194, sha256: '636aa5c79f2693632e9921b8bbb050038ba11672e02346c06c20f991aed096f9' },
  'linux-arm64': { bytes: 121_182_296, sha256: '0ed0e47d9e9f639197f508d62ada09e5c6b4c4c60edab3160a9312a733091df6' },
  'mac-arm64': { bytes: 99_221_129, sha256: '77da14e75d7f2568e6f7898d3df7cdc6faac74b15e903b2c9d486ebb6ca9b929' },
  'mac-x64': { bytes: 104_748_425, sha256: 'a54292aaacbb77f76f6ef47558e7c51ab884044e0adacca315567f83c060bcc4' },
  win32: { bytes: 114_295_943, sha256: '56b30d2d6c35775ebf8dc3618680f6529e1c38c87f7feb28a16e9904273d51f7' },
  win64: { bytes: 120_822_223, sha256: '3ac2561f02d9d87aadc0399d00b9002d718a4c365624fa67db9e7bfaf6b1a568' },
} as const;
export interface BrowserRelease { version: string; platform: string; bytes: number; sha256: string; url: string }
export function browserRelease(platform: NodeJS.Platform = process.platform, arch: string = process.arch): BrowserRelease | undefined {
  const name = platform === 'darwin' ? arch === 'arm64' ? 'mac-arm64' : arch === 'x64' ? 'mac-x64' : undefined : platform === 'linux' ? arch === 'x64' ? 'linux64' : arch === 'arm64' ? 'linux-arm64' : undefined : platform === 'win32' ? arch === 'ia32' ? 'win32' : arch === 'x64' || arch === 'arm64' ? 'win64' : undefined : undefined;
  return name ? { version: VERSION, platform: name, ...ARCHIVES[name], url: `https://storage.googleapis.com/chrome-for-testing-public/${VERSION}/${name}/chrome-headless-shell-${name}.zip` } : undefined;
}

export function safeArchiveTarget(destination: string, root: string, entry: yauzl.Entry): string {
  const mode = entry.externalFileAttributes >>> 16;
  const type = mode & 0o170000;
  const directory = entry.fileName.endsWith('/');
  const relative = entry.fileName.startsWith(root) ? entry.fileName.slice(root.length) : undefined;
  const target = relative === undefined ? undefined : path.resolve(destination, relative);
  if (relative === undefined || target === undefined || (relative !== '' && !target.startsWith(destination + path.sep)) || relative.includes('\\') || relative.split('/').includes('..') || (type !== 0 && type !== (directory ? 0o040000 : 0o100000)) || (entry.generalPurposeBitFlag & 1) !== 0 || ![0, 8].includes(entry.compressionMethod)) throw new Error('Preview browser archive contains an unsafe entry.');
  return target;
}

async function extract(archive: string, destination: string, release: BrowserRelease, signal: AbortSignal): Promise<void> {
  const zip = await new Promise<yauzl.ZipFile>((resolve, reject) => yauzl.open(archive, { lazyEntries: true, autoClose: true }, (error, opened) => error || !opened ? reject(error ?? new Error('Cannot open browser archive.')) : resolve(opened)));
  const abort = () => zip.close();
  signal.addEventListener('abort', abort, { once: true });
  let found = false;
  let extractedBytes = 0;
  try {
    await fs.mkdir(destination, { mode: 0o700 });
    await new Promise<void>((resolve, reject) => {
      zip.on('error', reject);
      zip.on('end', resolve);
      zip.on('close', () => { if (signal.aborted) reject(signal.reason); });
      zip.on('entry', (entry: yauzl.Entry) => {
        void (async () => {
          signal.throwIfAborted();
          const target = safeArchiveTarget(destination, `chrome-headless-shell-${release.platform}/`, entry);
          if (entry.fileName.endsWith('/')) await fs.mkdir(target, { recursive: true, mode: 0o700 });
          else {
            extractedBytes += entry.uncompressedSize;
            if (extractedBytes > 1024 * 1024 * 1024) throw new Error('Preview browser archive is too large.');
            await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
            const stream = await new Promise<Readable>((resolveStream, rejectStream) => zip.openReadStream(entry, (error, readable) => error || !readable ? rejectStream(error) : resolveStream(readable)));
            await pipeline(stream, createWriteStream(target, { flags: 'wx', mode: 0o600 }), { signal });
            const mode = (entry.externalFileAttributes >>> 16) & 0o777;
            if (process.platform !== 'win32' && mode) await fs.chmod(target, mode & 0o700);
            if (path.basename(target) === (process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell') && path.dirname(target) === destination) found = true;
          }
          zip.readEntry();
        })().catch(error => { zip.close(); reject(error); });
      });
      zip.readEntry();
    });
    signal.throwIfAborted();
    if (!found) throw new Error('Preview browser archive has no executable.');
  } finally { signal.removeEventListener('abort', abort); zip.close(); }
}

export class PreviewBrowser {
  private readonly controller = new AbortController();
  private installation?: Promise<string>;
  private downloaded = 0;
  private unpacking = false;
  private readonly release = browserRelease();
  private readonly root: string;
  constructor(dataDir: string) { this.root = path.join(dataDir, 'chrome-headless-shell', this.release?.platform ?? 'unsupported'); }
  private get executablePath(): string | undefined { return this.release ? path.join(this.root, this.release.version, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell') : undefined; }
  async installed(): Promise<string | undefined> {
    const executable = this.executablePath;
    if (!executable) return undefined;
    const info = await fs.stat(executable).catch(() => undefined);
    return info?.isFile() && (process.platform === 'win32' || (info.mode & 0o111) !== 0) ? executable : undefined;
  }
  async executable(signal?: AbortSignal): Promise<string> {
    signal?.throwIfAborted();
    this.controller.signal.throwIfAborted();
    const installed = await this.installed();
    if (installed) return installed;
    if (!this.release) throw new Error(`HTML preview is unavailable on ${process.platform}-${process.arch}. Publishing still works.`);
    if (!this.installation) {
      this.downloaded = 0;
      this.unpacking = false;
      this.installation = this.install(this.release).catch(error => { this.installation = undefined; throw error; });
      void this.installation.catch(() => {});
    }
    const waiting = AbortSignal.any([this.controller.signal, ...(signal ? [signal] : []), AbortSignal.timeout(45_000)]);
    return new Promise<string>((resolve, reject) => {
      const abort = () => reject(waiting.reason?.name === 'TimeoutError' ? new Error(`Installing preview browser: ${this.unpacking ? 'unpacking' : `${Math.round(this.downloaded / 1_000_000)} of ${Math.round(this.release!.bytes / 1_000_000)} MB`}. Call html_preview again in a minute.`) : waiting.reason);
      if (waiting.aborted) return abort();
      waiting.addEventListener('abort', abort, { once: true });
      this.installation!.then(resolve, reject).finally(() => waiting.removeEventListener('abort', abort));
    });
  }
  private async install(release: BrowserRelease): Promise<string> {
    const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(15 * 60_000)]);
    await fs.mkdir(this.root, { recursive: true, mode: 0o700 });
    const staging = await fs.mkdtemp(path.join(this.root, '.install-'));
    try {
      const response = await fetch(release.url, { signal });
      if (!response.ok || !response.body) throw new Error('Preview browser download failed.');
      const archive = path.join(staging, 'download.zip');
      const file = await fs.open(archive, 'wx', 0o600);
      const digest = createHash('sha256');
      try {
        for await (const chunk of Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>)) {
          const bytes = chunk as Buffer;
          this.downloaded += bytes.length;
          if (this.downloaded > release.bytes) throw new Error('Preview browser download exceeded its pinned size.');
          digest.update(bytes);
          let offset = 0;
          while (offset < bytes.length) {
            const { bytesWritten } = await file.write(bytes, offset, bytes.length - offset);
            if (bytesWritten === 0) throw new Error('Preview browser archive write failed.');
            offset += bytesWritten;
          }
        }
      } finally { await file.close(); }
      if (this.downloaded !== release.bytes || digest.digest('hex') !== release.sha256) throw new Error('Preview browser download failed its size or SHA-256 check.');
      this.unpacking = true;
      const unpacked = path.join(staging, 'browser');
      await extract(archive, unpacked, release, signal);
      const destination = path.join(this.root, release.version);
      if (await this.installed()) return this.executablePath!;
      await fs.rm(destination, { recursive: true, force: true });
      await fs.rename(unpacked, destination);
      return this.executablePath!;
    } finally { await fs.rm(staging, { recursive: true, force: true }); }
  }
  async dispose(): Promise<void> { this.controller.abort(new Error('Preview browser stopped.')); await this.installation?.catch(() => {}); }
}
