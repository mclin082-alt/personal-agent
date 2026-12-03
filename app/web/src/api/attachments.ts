import { type AttachmentListItem, attachmentListResponseSchema } from '@pa/domain';

/** The student's uploaded files, newest first (Library → 媒体, ADR 0044). */
export async function fetchAttachments(): Promise<AttachmentListItem[]> {
  const res = await fetch('/api/attachments', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('attachments');
  return attachmentListResponseSchema.parse(await res.json()).attachments;
}

export const attachmentUrl = (id: string) => `/api/attachments/${id}`;
