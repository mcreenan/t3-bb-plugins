import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type yauzl from 'yauzl';
import { browserRelease, safeArchiveTarget } from './PreviewBrowser.js';
import { BrowserService } from './service.js';

const entry = (fileName: string, mode = 0o100600): yauzl.Entry => ({ fileName, externalFileAttributes: mode << 16, generalPurposeBitFlag: 0, compressionMethod: 8 }) as yauzl.Entry;

test('archive extraction rejects traversal, symlinks, and entries outside expected root', () => {
  const root = 'chrome-headless-shell-mac-arm64/';
  const destination = path.resolve('/tmp/extracted-browser');
  assert.equal(safeArchiveTarget(destination, root, entry(root + 'chrome-headless-shell')), path.join(destination, 'chrome-headless-shell'));
  for (const item of [entry(root + '../outside'), entry(root + '/tmp/outside'), entry(root + 'folder/../../outside'), entry(root + 'bad\\path'), entry('different-root/file'), entry(root + 'link', 0o120777)]) assert.throws(() => safeArchiveTarget(destination, root, item), /unsafe entry/);
  assert.throws(() => safeArchiveTarget(destination, root, { ...entry(root + 'file'), generalPurposeBitFlag: 1 } as yauzl.Entry));
});

test('every supported browser build has a pinned digest and byte count', () => {
  for (const [platform, arch] of [['darwin', 'arm64'], ['darwin', 'x64'], ['linux', 'x64'], ['linux', 'arm64'], ['win32', 'ia32'], ['win32', 'x64'], ['win32', 'arm64']] as const) {
    const release = browserRelease(platform, arch)!;
    assert.match(release.sha256, /^[a-f0-9]{64}$/);
    assert.ok(release.bytes > 90_000_000);
    assert.ok(release.url.includes(release.version));
  }
  assert.equal(browserRelease('linux', 'riscv64'), undefined);
});

test('measurement without installed Chrome does not create or download anything', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-browser-test-'));
  const service = new BrowserService(directory);
  try {
    assert.equal(await service.measure('<p>hello</p>', false, [728]), undefined);
    assert.deepEqual(await fs.readdir(directory), []);
  } finally { await service.dispose(); await fs.rm(directory, { recursive: true, force: true }); }
});

test('disposed browser service rejects preview without installing', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-browser-test-'));
  const service = new BrowserService(directory);
  try {
    await service.dispose();
    await assert.rejects(service.preview('<p>hello</p>', false), /stopped/);
    assert.deepEqual(await fs.readdir(directory), []);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
