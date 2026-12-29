import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createFakePluginHost, makeThreadResponse, experimental_scanPublicSdkOnly } from '@get-bb/plugin-sdk/testing';
import { readFileSync } from 'node:fs';
import plugin from './server.js';

const PKG_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

test('the plugin uses public SDK APIs and declared runtime dependencies', async () => {
  const scan = await experimental_scanPublicSdkOnly(fileURLToPath(new URL('.', import.meta.url)), {
    allow: [/^react$/, /^parse5$/, /^file-type$/, /^yauzl$/, /^postcss$/],
  });
  assert.deepEqual(scan.violations, []);
  assert.deepEqual(scan.privateDependencies, []);
});

function fixture() {
  const files = new Map<string, string>();
  const { bb, harness } = createFakePluginHost({
    pluginId: 't3-code-viz',
    sdk: {
      threads: {
        get: async ({ threadId }) => makeThreadResponse({ id: threadId, environmentId: 'env-test' }),
        storageLocation: async ({ threadId }) => ({ hostId: 'host-test', storageRootPath: `/storage/${threadId}` }),
      },
      files: {
        write: async ({ path, rootPath, content }) => {
          assert.ok(path.startsWith(`${rootPath}/t3-html/`));
          files.set(path, content);
          return { path, sha256: createHash('sha256').update(content).digest('hex'), sizeBytes: Buffer.byteLength(content) };
        },
        read: async ({ path, rootPath }) => {
          assert.ok(path.startsWith(`${rootPath}/t3-html/`));
          const content = files.get(path);
          assert.ok(content);
          return { path, content, contentEncoding: 'utf8', sizeBytes: Buffer.byteLength(content), sha256: 'test' };
        },
        remove: async ({ path }) => { files.delete(path); return { ok: true }; },
      },
    },
  });
  return { bb, harness, files };
}

test('publication survives reload, remains thread-bound, and deletion removes its record', async () => {
  const { bb, harness, files } = fixture();
  let active = harness;
  try {
    plugin(bb);
    const result = await harness.behavior.callAgentTool('html_render', {
      html: '<h1>Report</h1>', title: 'Report', height: 420,
    }, { threadId: 'thread-a' });
    assert.ok(typeof result !== 'string');
    const block = result.content[0];
    assert.ok(block?.type === 'text');
    const published = JSON.parse(block.text) as { id: string; directive: string };
    assert.equal(published.directive, `::t3-html{id="${published.id}"}`);
    assert.equal(files.size, 1);
    active = (await harness.lifecycle.reload(plugin)).harness;
    const page = await active.behavior.callRpc('render_get', { threadId: 'thread-a', id: published.id }) as { title: string; html: string };
    assert.equal(page.title, 'Report');
    assert.match(page.html, /<h1>Report<\/h1>/);
    await assert.rejects(active.behavior.callRpc('render_get', { threadId: 'thread-b', id: published.id }));
    await active.behavior.emitThreadEvent('thread.deleted', { thread: makeThreadResponse({ id: 'thread-a' }) });
    await assert.rejects(active.behavior.callRpc('render_get', { threadId: 'thread-a', id: published.id }));
  } finally { await active.lifecycle.dispose(); }
});

test('cancellation after a file write removes the unpublished file', async () => {
  const { bb, harness, files } = fixture();
  const controller = new AbortController();
  harness.inspection.sdk.stub('files.write', async ({ path, content }) => {
    files.set(path, content);
    controller.abort();
    return { path, sha256: 'test', sizeBytes: Buffer.byteLength(content) };
  });
  try {
    plugin(bb);
    await assert.rejects(harness.behavior.callAgentTool('html_render', {
      html: '<p>Cancelled</p>', title: 'Cancelled', height: 300,
    }, { threadId: 'thread-a', signal: controller.signal }));
    assert.equal(files.size, 0);
  } finally { await harness.lifecycle.dispose(); }
});

test('version answers the plugin id, package version and contract', async () => {
  const { bb, harness } = fixture();
  try {
    plugin(bb);
    assert.deepEqual(await harness.behavior.callRpc('version', null), { id: 't3-code-viz', version: PKG_VERSION, contract: 1 });
  } finally {
    await harness.lifecycle.dispose();
  }
});
