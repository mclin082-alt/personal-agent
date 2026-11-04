import { MAX_MODEL_IMAGES, PDF_MAX_PAGES, PDF_TEXT_MAX_CHARS } from '@pa/domain';
import { hasTextLayer, inspectPdf, prepareModelImage, renderPdfPages } from '../../platform/media.ts';
import { extractionUserPrompt } from './prompt.ts';

/**
 * Turns a message and its attachments into one model request (ADR 0017):
 * images are downscaled; text PDFs go in as text; scanned PDFs as page images.
 * At most MAX_MODEL_IMAGES images per call (ADR 0014); pages beyond that are skipped and reported.
 */
export interface InputAttachment {
  readonly kind: 'image' | 'pdf';
  readonly name: string;
  readonly bytes: Buffer;
}

export type InputKind = 'text' | 'image' | 'pdf-text' | 'pdf-scan';

export interface ModelInput {
  readonly user: string;
  readonly images: Buffer[];
  /** Scanned PDF pages not sent because of the image cap. */
  readonly skippedPages: number;
  readonly kinds: ReadonlySet<InputKind>;
}

export async function buildModelInput(input: {
  readonly text: string;
  readonly receivedAt: Date;
  readonly attachments: readonly InputAttachment[];
  readonly earlier?: { readonly text: string; readonly question: string | null } | null;
}): Promise<ModelInput> {
  const images: Buffer[] = [];
  const documents: { name: string; text: string }[] = [];
  const kinds = new Set<InputKind>();
  if (input.text) kinds.add('text');
  let skippedPages = 0;
  let pdfChars = 0;

  for (const a of input.attachments) {
    if (a.kind === 'image') {
      kinds.add('image');
      if (images.length < MAX_MODEL_IMAGES) images.push(await prepareModelImage(a.bytes));
      continue;
    }
    const info = await inspectPdf(a.bytes, PDF_MAX_PAGES);
    if (hasTextLayer(info)) {
      kinds.add('pdf-text');
      const room = Math.max(0, PDF_TEXT_MAX_CHARS - pdfChars);
      const text = info.pageTexts.join('\n\n').slice(0, room);
      pdfChars += text.length;
      documents.push({ name: a.name, text });
    } else {
      kinds.add('pdf-scan');
      const budget = MAX_MODEL_IMAGES - images.length;
      const pages = Math.min(info.pages, PDF_MAX_PAGES);
      images.push(...(await renderPdfPages(a.bytes, Math.min(pages, budget))));
      skippedPages += Math.max(0, pages - budget);
    }
  }

  return {
    user: extractionUserPrompt({
      text: input.text,
      receivedAt: input.receivedAt,
      earlier: input.earlier ?? null,
      documents,
      imageCount: images.length,
    }),
    images,
    skippedPages,
    kinds,
  };
}
