import { createHash } from 'node:crypto';
import {
  detectFileKind,
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  PDF_MAX_PAGES,
  safeFileName,
  type UploadErrorCode,
} from '@pa/domain';
import { inspectPdf, MediaError, normalizeStoredImage } from '../../platform/media.ts';

/** A checked upload, ready to store (ADR 0017). */
export interface PreparedFile {
  readonly kind: 'image' | 'pdf';
  readonly mime: 'image/jpeg' | 'application/pdf';
  readonly bytes: Buffer;
  readonly name: string;
  readonly pages: number | null;
  readonly sha256: string;
}

export interface RawFile {
  readonly bytes: Buffer;
  readonly filename?: string | undefined;
}

export type PrepareResult =
  | { readonly ok: true; readonly files: PreparedFile[] }
  | { readonly ok: false; readonly error: UploadErrorCode };

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/**
 * Checks every file by content, not by name or declared type. Images are re-encoded to JPEG
 * without metadata before they are stored; PDFs are stored as sent after the page check.
 */
export async function prepareFiles(raw: readonly RawFile[]): Promise<PrepareResult> {
  if (raw.length > MAX_ATTACHMENTS) return { ok: false, error: 'too_many_files' };
  const files: PreparedFile[] = [];
  for (const f of raw) {
    if (f.bytes.length > MAX_FILE_BYTES) return { ok: false, error: 'file_too_large' };
    const kind = detectFileKind(f.bytes);
    if (!kind) return { ok: false, error: 'unsupported_file_type' };
    try {
      if (kind === 'pdf') {
        const info = await inspectPdf(f.bytes, 1);
        if (info.pages > PDF_MAX_PAGES) return { ok: false, error: 'pdf_too_many_pages' };
        files.push({
          kind: 'pdf',
          mime: 'application/pdf',
          bytes: f.bytes,
          name: safeFileName(f.filename, kind),
          pages: info.pages,
          sha256: sha256(f.bytes),
        });
      } else {
        const stored = await normalizeStoredImage(f.bytes);
        // Dedup on the original bytes: the same screenshot sent twice is the same message.
        files.push({
          kind: 'image',
          mime: 'image/jpeg',
          bytes: stored,
          name: safeFileName(f.filename, kind),
          pages: null,
          sha256: sha256(f.bytes),
        });
      }
    } catch (err) {
      if (err instanceof MediaError) return { ok: false, error: 'file_unreadable' };
      throw err;
    }
  }
  return { ok: true, files };
}
