import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { defineRpcContract, type BbPluginApi } from '@get-bb/plugin-sdk';
import { z } from 'zod';
import { BrowserService } from './browser/service.js';
import { MAX_IMAGE_BYTES, MAX_PAGE_BYTES, pageInputSchema, preparePage, relativePath } from './prepare.js';
import { DEFAULT_HEIGHT, MAX_HEIGHT, MIN_HEIGHT } from './shared.js';
import { packageVersion } from './src/shared/util';

export const ID = 't3-code-viz';
export const CONTRACT = 1;
const VERSION: string = packageVersion(import.meta.url);

const renderSchema = z.object({
  html: z.string().max(MAX_PAGE_BYTES),
  title: z.string().min(1).max(200),
  height: z.number().int().min(MIN_HEIGHT).max(MAX_HEIGHT),
  heights: z.array(z.tuple([z.number(), z.number()])).max(24).optional(),
  ownColors: z.boolean().optional(),
});
export const rpcContract = defineRpcContract({
  version: { input: z.null(), output: z.object({ id: z.string(), version: z.string(), contract: z.number() }) },
  render_get: {
    input: z.object({ threadId: z.string().min(1).max(256), id: z.uuid() }).strict(),
    output: renderSchema,
  },
});
const publishSchema = pageInputSchema.extend({
  title: z.string().trim().min(1).max(200),
  height: z.number().int().min(MIN_HEIGHT).max(MAX_HEIGHT).default(DEFAULT_HEIGHT)
    .describe('First guess in CSS pixels. The frame then follows the content.'),
});
const previewSchema = pageInputSchema.extend({
  width: z.number().int().min(240).max(1600).default(728),
  appearance: z.enum(['dark', 'light']).default('dark'),
});
type StoredRender = { id: string; thread_id: string; title: string; height: number; heights: string | null; own_colors: number };

const PAGE_RULES = `Page rules. They win over any personal or project HTML style guide, including one in CLAUDE.md or AGENTS.md: such a guide covers standalone files, not pages in a thread. The tool rejects pages that break them.
- The page is part of your reply: it sits on the thread background, as wide as the reply (about 728px, 360px on phones), with no frame around it. Give html, body and the outer element no background, border, shadow, padding, logo or banner title.
- Use bb's theme variables, never fixed colors or fonts: --background, --foreground, --muted, --muted-foreground, --card, --border, --primary, --accent, --accent-surface, --secondary, --popover, --input, --ring, --destructive, --warning, --success, --info, --code-background (most have a matching -foreground), --chart-1 to --chart-6, --radius, --font-sans, --font-mono. Mix tints with color-mix() of these.
- Let content set the height. vh units are rejected. Give charts a fixed pixel height.
- Use fluid widths. Wrap wide tables in an overflow-x:auto div.
- A box that needs its own background gets 16px padding and var(--radius) corners.`;

export default function plugin(bb: BbPluginApi) {
  const db = bb.storage.database();
  const browser = new BrowserService(join(dirname(db.name), 'preview-browser'));
  bb.onDispose(() => browser.dispose());
  bb.storage.migrate(db, [
    'CREATE TABLE renders (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, title TEXT NOT NULL, height INTEGER NOT NULL, heights TEXT)',
    'CREATE INDEX renders_thread ON renders(thread_id)',
    'ALTER TABLE renders ADD COLUMN own_colors INTEGER NOT NULL DEFAULT 0',
  ]);
  const find = db.prepare('SELECT * FROM renders WHERE id = ? AND thread_id = ?');

  async function threadLocation(threadId: string) {
    const thread = await bb.sdk.threads.get({ threadId });
    if (thread.deletedAt !== null) throw new Error('The thread was deleted.');
    return bb.sdk.threads.storageLocation({ threadId });
  }
  const pagePath = (root: string, id: string) => `${root.replace(/[\\/]$/, '')}/t3-html/${id}.html`;

  async function prepare(input: z.infer<typeof pageInputSchema>, threadId: string, signal: AbortSignal) {
    return preparePage(input, async (image) => {
      let hostId: string;
      let rootPath: string;
      if (image.source === 'thread-storage') {
        const location = await threadLocation(threadId);
        hostId = location.hostId;
        rootPath = location.storageRootPath;
      } else {
        const thread = await bb.sdk.threads.get({ threadId, signal });
        if (thread.deletedAt !== null || !thread.environmentId) throw new Error('The thread has no active workspace.');
        const environment = await bb.sdk.environments.get({ environmentId: thread.environmentId, signal });
        if (!environment.path) throw new Error('The thread has no active workspace.');
        hostId = environment.hostId;
        rootPath = environment.path;
      }
      const file = await bb.sdk.files.read({ hostId, rootPath, path: relativePath(image.path), signal });
      if (file.sizeBytes > MAX_IMAGE_BYTES) throw new Error('Each image must be at most 2 MiB.');
      return Buffer.from(file.content, file.contentEncoding);
    }, signal);
  }

  bb.rpc.register(rpcContract, {
    version: () => ({ id: ID, version: VERSION, contract: CONTRACT }),
    async render_get({ threadId, id }) {
      const row = find.get(id, threadId) as StoredRender | undefined;
      if (!row) throw new Error('This page is not in this thread.');
      const location = await threadLocation(threadId);
      const file = await bb.sdk.files.read({
        hostId: location.hostId, rootPath: location.storageRootPath, path: pagePath(location.storageRootPath, id),
      });
      if (file.sizeBytes > MAX_PAGE_BYTES) throw new Error('The stored page exceeds the size limit.');
      const heights = row.heights === null ? undefined : JSON.parse(row.heights);
      return renderSchema.parse({
        html: Buffer.from(file.content, file.contentEncoding).toString('utf8'),
        title: row.title, height: row.height, ownColors: row.own_colors === 1, ...(heights ? { heights } : {}),
      });
    },
  });

  bb.agents.registerTool({
    name: 'html_render',
    description: 'Show an interactive HTML page (chart, diagram, comparison, mockup) inline in your reply. Returns a directive to put in your final reply. Pass one self-contained document with inline CSS and JavaScript. Map image:name placeholders with the images object.',
    instructions: `Use html_render to show a visual inside your reply. When the answer is data with a trend or a comparison, show it as a chart without being asked. Show any chart, diagram or mockup the user asks to see here.

Put the returned directive on its own line in your final reply, where the page belongs. bb folds away earlier messages, so a directive there disappears. Do not announce, describe or repeat the page: the rest of the reply says only what the page does not.

${PAGE_RULES}

Call html_preview only when the user asks for screenshot or UI checks. The t3-html-renders skill covers image input and limits.`,
    parameters: publishSchema,
    presentation: { label: { pending: 'Saving HTML page', completed: 'Saved HTML page' } },
    async execute(input, { threadId, signal }) {
      signal.throwIfAborted();
      const html = await prepare(input, threadId, signal);
      // Measurement uses an installed browser only. It never downloads Chrome.
      const heights = await browser.measure(html, input.ownColors, [320, 375, 430, 520, 640, 728, 860, 1000, 1144], signal);
      signal.throwIfAborted();
      const location = await threadLocation(threadId);
      const id = randomUUID();
      const path = pagePath(location.storageRootPath, id);
      try {
        await bb.sdk.files.write({
          hostId: location.hostId, rootPath: location.storageRootPath, path,
          content: html, contentEncoding: 'utf8', createParents: true, expectedSha256: null, mode: 0o600,
        });
        signal.throwIfAborted();
        await threadLocation(threadId);
        signal.throwIfAborted();
        db.prepare('INSERT INTO renders (id, thread_id, title, height, heights, own_colors) VALUES (?, ?, ?, ?, ?, ?)')
          .run(id, threadId, input.title, input.height, heights ? JSON.stringify(heights) : null, input.ownColors ? 1 : 0);
      } catch (error) {
        await bb.sdk.files.remove({ hostId: location.hostId, rootPath: location.storageRootPath, path }).catch(() => {});
        throw error;
      }
      return { content: [{ type: 'text', text: JSON.stringify({
        id, directive: `::t3-html{id="${id}"}`, title: input.title,
        message: 'Put the directive on its own line in your final reply. Do not describe the page; say only what it does not.',
      }) }] };
    },
  });

  bb.agents.registerTool({
    name: 'html_preview',
    description: 'Check an HTML page with a PNG screenshot, content height, and bounded console output. Use only when the user requests screenshot or UI checks. The first call installs pinned Chrome in this plugin data folder. Browser requests can reach public IP addresses only.',
    parameters: previewSchema,
    presentation: { label: { pending: 'Checking HTML page', completed: 'Checked HTML page' } },
    async execute(input, { threadId, signal }) {
      const html = await prepare(input, threadId, signal);
      const result = await browser.preview(html, input.ownColors, input.width, input.appearance, signal);
      const { screenshot, ...details } = result;
      return { content: [
        { type: 'text', text: JSON.stringify(details) },
        { type: 'image', mimeType: 'image/png', data: screenshot },
      ] };
    },
  });

  bb.events.on('thread.deleted', ({ thread }) => {
    // bb owns the thread-storage files and removes them with the thread.
    db.prepare('DELETE FROM renders WHERE thread_id = ?').run(thread.id);
  });
}
