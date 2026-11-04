import { readFileSync } from 'node:fs';
import { detectFileKind } from '@pa/domain';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  hasTextLayer,
  inspectPdf,
  MediaError,
  normalizeStoredImage,
  prepareModelImage,
  renderPdfPages,
} from './media.ts';

const fixture = (name: string) => readFileSync(new URL(`../../test/fixtures/${name}`, import.meta.url));

describe('images', () => {
  it('stores JPEG without metadata, applies orientation and caps the size', async () => {
    const withGps = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#abc' } })
      .withMetadata({ exif: { IFD0: { Artist: 'someone', Copyright: 'x' } }, orientation: 6 })
      .jpeg()
      .toBuffer();
    const stored = await normalizeStoredImage(withGps);
    expect(detectFileKind(stored)).toBe('jpeg');
    const meta = await sharp(stored).metadata();
    expect(meta.exif).toBeUndefined();
    // orientation 6 means rotated 90°: width and height swap, long edge 2048
    expect([meta.width, meta.height]).toEqual([1536, 2048]);
    const model = await sharp(await prepareModelImage(stored)).metadata();
    expect(Math.max(model.width ?? 0, model.height ?? 0)).toBe(1600);
  });

  it('keeps small images small and converts PNG', async () => {
    const out = await sharp(await normalizeStoredImage(fixture('notice.png'))).metadata();
    expect(out.format).toBe('jpeg');
    expect(out.width).toBe(780);
  });

  it('reports broken images as unreadable', async () => {
    const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);
    await expect(normalizeStoredImage(broken)).rejects.toBeInstanceOf(MediaError);
  });
});

describe('pdf', () => {
  it('reads the text layer of a text PDF', async () => {
    const info = await inspectPdf(fixture('notice-text.pdf'), 5);
    expect(info.pages).toBe(1);
    expect(info.pageTexts[0]).toContain('11月10日（周一）17:00');
    expect(hasTextLayer(info)).toBe(true);
  });

  it('detects a scanned PDF and renders its page for the vision model', async () => {
    const pdf = fixture('notice-scan.pdf');
    const info = await inspectPdf(pdf, 5);
    expect(info.pages).toBe(1);
    expect(hasTextLayer(info)).toBe(false);
    const [page] = await renderPdfPages(pdf, 4);
    expect(page && detectFileKind(page)).toBe('jpeg');
    const meta = await sharp(page).metadata();
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(1600);
  });

  it('counts pages but reads text only up to the limit', async () => {
    const info = await inspectPdf(fixture('six-pages.pdf'), 5);
    expect(info.pages).toBe(6);
    expect(info.pageTexts).toHaveLength(5);
  });

  it('reports truncated and fake PDFs as unreadable', async () => {
    const pdf = fixture('notice-text.pdf');
    await expect(inspectPdf(pdf.subarray(0, 200), 5)).rejects.toBeInstanceOf(MediaError);
    await expect(inspectPdf(Buffer.from('%PDF-1.7 not really'), 5)).rejects.toBeInstanceOf(MediaError);
  });
});
