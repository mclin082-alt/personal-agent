import { createCanvas } from '@napi-rs/canvas';
import { type FileKind, MODEL_IMAGE_MAX_EDGE, STORED_IMAGE_MAX_EDGE } from '@pa/domain';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

/**
 * Image and PDF processing (ADR 0016). Everything here works on bytes the server already
 * checked by magic number; any decode failure is reported as unreadable, never thrown raw.
 */
export class MediaError extends Error {
  override readonly name = 'MediaError';
  constructor(readonly kind: 'unreadable' | 'encrypted') {
    super(`file ${kind}`);
  }
}

/** Huge or decompression-bomb images are refused before they are decoded. */
const MAX_INPUT_PIXELS = 40_000_000;

async function toJpeg(input: Buffer, maxEdge: number, quality: number): Promise<Buffer> {
  try {
    // rotate() applies EXIF orientation; re-encoding drops all metadata (GPS, device) for F11.
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new MediaError('unreadable');
  }
}

/** What is stored for an uploaded image: JPEG, at most 2048 px, no metadata. */
export function normalizeStoredImage(input: Buffer): Promise<Buffer> {
  return toJpeg(input, STORED_IMAGE_MAX_EDGE, 85);
}

/** What the model receives for an image: JPEG, at most 1600 px. */
export function prepareModelImage(input: Buffer): Promise<Buffer> {
  return toJpeg(input, MODEL_IMAGE_MAX_EDGE, 80);
}

export interface PdfInfo {
  readonly pages: number;
  /** Text per page, in reading order as pdf.js gives it. */
  readonly pageTexts: readonly string[];
}

type RenderCanvas = Parameters<pdfjs.PDFPageProxy['render']>[0]['canvas'];

/** Opens a PDF; the returned close() frees the worker-side document. */
async function openPdf(input: Buffer) {
  const task = pdfjs.getDocument({
    data: new Uint8Array(input),
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    return { doc, close: () => task.destroy() };
  } catch (err) {
    await task.destroy().catch(() => undefined);
    throw new MediaError((err as Error).name === 'PasswordException' ? 'encrypted' : 'unreadable');
  }
}

/** Page count and text layer. Text is read only up to `maxPages` pages. */
export async function inspectPdf(input: Buffer, maxPages: number): Promise<PdfInfo> {
  const { doc, close } = await openPdf(input);
  try {
    const pageTexts: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pageTexts.push(
        content.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
          .join('')
          .trim(),
      );
    }
    return { pages: doc.numPages, pageTexts };
  } catch (err) {
    if (err instanceof MediaError) throw err;
    throw new MediaError('unreadable');
  } finally {
    await close();
  }
}

/** A PDF counts as text when its pages carry this many non-space characters on average. */
const MIN_TEXT_CHARS_PER_PAGE = 30;

export function hasTextLayer(info: PdfInfo): boolean {
  const chars = info.pageTexts.join('').replace(/\s/g, '').length;
  return info.pageTexts.length > 0 && chars / info.pageTexts.length >= MIN_TEXT_CHARS_PER_PAGE;
}

/** Renders the first `count` pages to JPEG for the vision model (scanned PDFs). */
export async function renderPdfPages(input: Buffer, count: number): Promise<Buffer[]> {
  const { doc, close } = await openPdf(input);
  try {
    const out: Buffer[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, count); i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(3, MODEL_IMAGE_MAX_EDGE / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as RenderCanvas, viewport }).promise;
      out.push(await toJpeg(canvas.toBuffer('image/png'), MODEL_IMAGE_MAX_EDGE, 80));
    }
    return out;
  } catch (err) {
    if (err instanceof MediaError) throw err;
    throw new MediaError('unreadable');
  } finally {
    await close();
  }
}

export function mimeOf(kind: FileKind): string {
  return kind === 'pdf' ? 'application/pdf' : 'image/jpeg';
}
