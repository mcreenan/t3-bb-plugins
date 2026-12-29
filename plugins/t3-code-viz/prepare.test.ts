import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageDataUrl, pageInputSchema, preparePage, relativePath } from './prepare.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');

test('image input rejects path escapes and files renamed as images', async () => {
  for (const path of ['/tmp/a.png', '../a.png', 'a/../b.png', 'a\\b.png', 'C:/a.png', 'a\0.png']) {
    assert.throws(() => relativePath(path));
  }
  assert.equal(relativePath('shots/a.png'), 'shots/a.png');
  await assert.rejects(imageDataUrl(Buffer.from('PRIVATE_KEY=secret')), /supported raster image/);
  await assert.rejects(imageDataUrl(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')), /supported raster image/);
});

test('mapped image bytes remain in the page and missing maps fail', async () => {
  const paths: string[] = [];
  const html = await preparePage(pageInputSchema.parse({
    html: '<img src="image:shot"><script>const bg="image:shot"</script>',
    images: { shot: { source: 'thread-storage', path: 'shots/a.png' } },
  }), async (image) => { paths.push(image.path); return PNG; }, new AbortController().signal);
  assert.deepEqual(paths, ['shots/a.png']);
  assert.equal(html.split(`data:image/png;base64,${PNG.toString('base64')}`).length - 1, 2);
  await assert.rejects(preparePage(pageInputSchema.parse({ html: '<img src="image:missing">' }),
    async () => PNG, new AbortController().signal), /No image is mapped/);
});

test('page preparation stops after cancellation and bounds expanded images', async () => {
  const input = pageInputSchema.parse({ html: '<img src="image:shot">', images: { shot: { path: 'shot.png' } } });
  const controller = new AbortController();
  await assert.rejects(preparePage(input, async () => { controller.abort(); return PNG; }, controller.signal),
    { name: 'AbortError' });
  const repeated = '<img src="image:shot">'.repeat(5000);
  await assert.rejects(preparePage({ ...input, html: repeated }, async () => Buffer.concat([PNG, Buffer.alloc(1024)]), new AbortController().signal), /at most 5 MiB/);
});

test('a rejected page lists every problem and says the rules win', async () => {
  await assert.rejects(preparePage(pageInputSchema.parse({ html: '<style>body{background:#fff;font-family:Montserrat}</style>Report' }),
    async () => PNG, new AbortController().signal), (error: Error) => {
    assert.match(error.message, /background: #fff/);
    assert.match(error.message, /Montserrat/);
    assert.match(error.message, /win over any personal or project HTML style guide/);
    return true;
  });
});
