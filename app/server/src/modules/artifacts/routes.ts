import { ARTIFACT_FORMATS, artifactFileName } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import { artifactToDocx } from './export-docx.ts';
import { artifactToPdf } from './export-pdf.ts';
import type { Artifacts } from './service.ts';

const idParams = z.object({ id: z.uuid() });
const downloadQuery = z.object({ format: z.enum(ARTIFACT_FORMATS) });

const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  md: 'text/markdown; charset=utf-8',
} as const;

/** RFC 6266 attachment header with a UTF-8 file name (Chinese titles) and an ASCII fallback. */
function disposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export function registerArtifactRoutes(
  app: FastifyInstance,
  deps: { artifacts: Artifacts; identity: Identity },
): void {
  const { artifacts } = deps;
  const auth = { preHandler: requireUser(deps.identity) };

  app.get('/artifacts', auth, async (req, reply) =>
    reply.send({ artifacts: await artifacts.list(scopeOf(req)) }),
  );

  app.get('/artifacts/:id', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    const a = p.success ? await artifacts.get(scopeOf(req), p.data.id) : null;
    return a ? reply.send(a) : reply.code(404).send({ error: 'not_found' });
  });

  app.get('/artifacts/:id/download', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    const q = downloadQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid_format' });
    const a = p.success ? await artifacts.get(scopeOf(req), p.data.id) : null;
    if (!a) return reply.code(404).send({ error: 'not_found' });
    const format = q.data.format;
    const bytes =
      format === 'docx'
        ? await artifactToDocx(a.title, a.body)
        : format === 'pdf'
          ? artifactToPdf(a.title, a.body)
          : Buffer.from(a.body, 'utf8');
    return reply
      .header('content-type', MIME[format])
      .header('content-disposition', disposition(artifactFileName(a.title, format)))
      .header('cache-control', 'private, no-store')
      .header('x-content-type-options', 'nosniff')
      .send(bytes);
  });

  app.delete('/artifacts/:id', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    return (await artifacts.remove(scopeOf(req), p.data.id))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });
}
