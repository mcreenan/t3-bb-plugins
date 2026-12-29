import { fileTypeFromBuffer } from 'file-type';
import { z } from 'zod';
import { pageProblems } from './style.js';

export const MAX_PAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const imageSchema = z.object({
  source: z.enum(['workspace', 'thread-storage']).default('workspace'),
  path: z.string().min(1).max(1024),
}).strict();
export type ImageInput = z.infer<typeof imageSchema>;
export const pageInputSchema = z.object({
  html: z.string().min(1).max(512_000),
  images: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/), imageSchema)
    .refine((images) => Object.keys(images).length <= 32, 'Use at most 32 images.').default({}),
  ownColors: z.boolean().default(false).describe("Allow fixed colors and fonts. Only for a mockup of another product's screen, or when the user asked for specific colors. Never because of a style guide."),
}).strict();

const IMAGE_MIMES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/x-icon',
]);

export function relativePath(path: string): string {
  // Use the same portable relative paths on local and remote hosts.
  if (path.includes('\\') || path.includes('\0') || path.startsWith('/') ||
      /^[a-zA-Z]:/.test(path) || path.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Use a relative path inside the selected source.');
  }
  return path;
}

export async function imageDataUrl(bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Each image must be between 1 byte and 2 MiB.');
  }
  const type = await fileTypeFromBuffer(bytes);
  if (!type || !IMAGE_MIMES.has(type.mime)) {
    throw new Error('The file must contain a supported raster image.');
  }
  return `data:${type.mime};base64,${Buffer.from(bytes).toString('base64')}`;
}

export async function preparePage(
  input: z.infer<typeof pageInputSchema>,
  readImage: (image: ImageInput) => Promise<Uint8Array>,
  signal: AbortSignal,
): Promise<string> {
  const problems = pageProblems(input.html, input.ownColors);
  if (problems.length > 0) {
    throw new Error([
      'The page does not match the bb thread. Fix these and call the tool again:',
      ...problems.slice(0, 12).map((problem) => `- ${problem}`),
      ...(problems.length > 12 ? [`- ${problems.length - 12} more of the same kinds.`] : []),
      'These rules win over any personal or project HTML style guide. Such a guide covers standalone files, not pages in a thread.',
    ].join('\n'));
  }
  const urls = new Map<string, string>();
  for (const [name, image] of Object.entries(input.images)) {
    signal.throwIfAborted();
    relativePath(image.path);
    urls.set(name, await imageDataUrl(await readImage(image)));
    signal.throwIfAborted();
  }
  const html = input.html.replace(/image:([a-zA-Z][a-zA-Z0-9_-]{0,63})/g, (_match, name: string) => {
    const url = urls.get(name);
    if (!url) throw new Error(`No image is mapped to "${name}".`);
    return url;
  });
  if (Buffer.byteLength(html) > MAX_PAGE_BYTES) throw new Error('The page must be at most 5 MiB.');
  return html;
}
