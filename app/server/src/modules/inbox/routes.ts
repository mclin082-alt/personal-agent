import {
  MAX_ATTACHMENTS,
  MESSAGE_MAX_CHARS,
  sendMessageRequestSchema,
  type UploadErrorCode,
} from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { guestMessageGate, type Identity, requireUser, scopeOf } from '../identity/index.ts';
import type { Inbox } from './service.ts';
import { prepareFiles, type RawFile } from './uploads.ts';

const idParams = z.object({ id: z.uuid() });

export function registerInboxRoutes(app: FastifyInstance, deps: { inbox: Inbox; identity: Identity }): void {
  const { inbox } = deps;
  const auth = { preHandler: requireUser(deps.identity) };
  // A guest stops after the trial messages (ADR 0038); accounts pass straight through.
  const send = { preHandler: [requireUser(deps.identity), guestMessageGate(deps.identity)] };

  app.post('/messages', send, async (req, reply) => {
    const body = sendMessageRequestSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const result = await inbox.send(scopeOf(req), body.data.text);
    return reply.code(result.duplicate ? 200 : 202).send(result);
  });

  const uploadError = (error: UploadErrorCode) => ({ error });

  /** multipart/form-data: optional `text` field and 1–4 `files` (ADR 0017). */
  app.post('/messages/upload', send, async (req, reply) => {
    if (!req.isMultipart()) return reply.code(400).send({ error: 'invalid_request' });
    const raw: RawFile[] = [];
    let text = '';
    try {
      for await (const part of req.parts()) {
        if (part.type === 'file') {
          if (raw.length >= MAX_ATTACHMENTS) return reply.code(400).send(uploadError('too_many_files'));
          raw.push({ bytes: await part.toBuffer(), filename: part.filename });
        } else if (part.fieldname === 'text') {
          text = String(part.value ?? '');
        }
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send(uploadError('file_too_large'));
      if (code === 'FST_FILES_LIMIT') return reply.code(400).send(uploadError('too_many_files'));
      return reply.code(400).send({ error: 'invalid_request' });
    }
    text = text.trim();
    if (text.length > MESSAGE_MAX_CHARS) return reply.code(400).send({ error: 'invalid_request' });
    if (raw.length === 0 && !text) return reply.code(400).send(uploadError('empty_message'));
    const prepared = await prepareFiles(raw);
    if (!prepared.ok) {
      return reply.code(prepared.error === 'file_too_large' ? 413 : 400).send(uploadError(prepared.error));
    }
    const result = await inbox.send(scopeOf(req), text, prepared.files);
    return reply.code(result.duplicate ? 200 : 202).send(result);
  });

  app.get('/attachments', auth, async (req, reply) => {
    const rows = await inbox.listAttachments(scopeOf(req));
    return reply.send({
      attachments: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        mime: r.mime,
        size: r.size,
        name: r.name,
        pages: r.pages,
        messageId: r.messageId,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  });

  app.get('/attachments/:id', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_request' });
    const found = await inbox.readAttachment(scopeOf(req), params.data.id);
    if (!found) return reply.code(404).send({ error: 'not_found' });
    return reply
      .header('content-type', found.row.mime)
      .header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(found.row.name)}`)
      .header('cache-control', 'private, max-age=3600')
      .header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'")
      .send(found.bytes);
  });

  app.get('/conversation', auth, async (req, reply) => {
    return reply.send({ messages: await inbox.conversation(scopeOf(req)) });
  });

  app.post('/messages/:id/reprocess', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_request' });
    if (!(await inbox.reprocess(scopeOf(req), params.data.id))) {
      return reply.code(409).send({ error: 'not_reprocessable' });
    }
    return reply.code(202).send({ ok: true });
  });
}
