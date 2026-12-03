import { z } from 'zod';

/** Upload rules (ADR 0017, ADR 0014). All values are shared by the server and the web app. */
export const MAX_ATTACHMENTS = 4;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const PDF_MAX_PAGES = 5;
/** Images sent to the model per call, including rendered PDF pages. */
export const MAX_MODEL_IMAGES = 4;
/** PDF text sent to the model, after which it is cut. */
export const PDF_TEXT_MAX_CHARS = 6000;
/** Long edge of the stored image, and of the image sent to the model. */
export const STORED_IMAGE_MAX_EDGE = 2048;
export const MODEL_IMAGE_MAX_EDGE = 1600;

export const ACCEPTED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
/** For `<input accept>`; the server still checks content bytes. */
export const ACCEPT_ATTRIBUTE = ACCEPTED_MIME.join(',');

export type FileKind = 'jpeg' | 'png' | 'webp' | 'pdf';

const startsWith = (b: Uint8Array, sig: readonly number[], offset = 0) =>
  b.length >= offset + sig.length && sig.every((v, i) => b[offset + i] === v);

/** File type from content (magic bytes), never from the name or declared type (ADR 0017 §5). */
export function detectFileKind(b: Uint8Array): FileKind | null {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // %PDF-
  return null;
}

export const uploadErrorCodes = [
  'unsupported_file_type',
  'file_too_large',
  'too_many_files',
  'pdf_too_many_pages',
  'file_unreadable',
  'empty_message',
] as const;
export type UploadErrorCode = (typeof uploadErrorCodes)[number];

/** Student-facing texts (product text, Chinese). */
export const UPLOAD_ERROR_TEXT: Record<UploadErrorCode, string> = {
  unsupported_file_type: '暂不支持这种文件。目前只能发送图片（JPG / PNG / WebP）和 PDF。',
  file_too_large: `文件太大了，单个文件不能超过 ${MAX_FILE_BYTES / 1024 / 1024} MB。`,
  too_many_files: `一次最多发送 ${MAX_ATTACHMENTS} 个文件。`,
  pdf_too_many_pages: `PDF 最多 ${PDF_MAX_PAGES} 页。请只保留通知所在的页，或截图发送。`,
  file_unreadable: '这个文件打不开，可能已损坏或加密。可以截图后发送。',
  empty_message: '请输入文字或选择文件。',
};

/** Client-side precheck by declared type and size; the server repeats every check on content. */
export function precheckFiles(files: readonly { type: string; size: number }[]): UploadErrorCode | null {
  if (files.length > MAX_ATTACHMENTS) return 'too_many_files';
  for (const f of files) {
    if (!(ACCEPTED_MIME as readonly string[]).includes(f.type)) return 'unsupported_file_type';
    if (f.size > MAX_FILE_BYTES) return 'file_too_large';
  }
  return null;
}

export const attachmentViewSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['image', 'pdf']),
  mime: z.string(),
  size: z.number().int(),
  name: z.string(),
  pages: z.number().int().nullable(),
});
export type AttachmentView = z.infer<typeof attachmentViewSchema>;

/** GET /api/attachments: the student's files, newest first (Library → 媒体, ADR 0044). */
export const attachmentListItemSchema = attachmentViewSchema.extend({
  messageId: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type AttachmentListItem = z.infer<typeof attachmentListItemSchema>;
export const attachmentListResponseSchema = z.object({ attachments: z.array(attachmentListItemSchema) });

/** Keeps a display name short and free of path parts and control characters. */
export function safeFileName(raw: string | undefined, kind: FileKind): string {
  const base = (raw ?? '').split(/[\\/]/).pop() ?? '';
  const clean = [...base]
    .filter((c) => {
      const code = c.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('')
    .trim()
    .slice(0, 100);
  return clean || (kind === 'pdf' ? '文件.pdf' : '图片');
}
