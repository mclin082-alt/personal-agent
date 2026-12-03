import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { extraction, fakeLlm } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';
import { file, multipart, type Part } from './multipart.ts';

/** S3: image and PDF upload (ADR 0017), model input per type, rejections, access control. */
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const PNG = fixture('notice.png');
const TEXT_PDF = fixture('notice-text.pdf');
const SCAN_PDF = fixture('notice-scan.pdf');
const SIX_PDF = fixture('six-pages.pdf');
const SCAN_3_PDF = fixture('scan-3-pages.pdf');

describe('S3 uploads', () => {
  let dbs: TestDatabases;
  let text: ReturnType<typeof fakeLlm>;
  let vision: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  const clock = new Date('2026-11-04T02:00:00Z');

  const upload = (user: TestUser, parts: Part[]) => {
    const body = multipart(parts);
    return app.inject({
      method: 'POST',
      url: '/api/messages/upload',
      payload: body.payload,
      headers: { ...body.headers, cookie: user.cookie },
    });
  };
  const get = (user: TestUser, url: string) =>
    app.inject({ method: 'GET', url, headers: { cookie: user.cookie } });
  const lastReply = async (user: TestUser) => (await get(user, '/api/conversation')).json().messages.at(-1);
  const count = async (table: string) =>
    (await dbs.owner.db.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(table)}`))
      .rows[0]?.n;

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    text = fakeLlm([], 'text-model');
    vision = fakeLlm([], 'vision-model');
    await app?.close();
    stack = await buildTestStack(dbs, { llm: text.client, visionLlm: vision.client, now: () => clock });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('a screenshot is stored as JPEG without metadata and goes to the vision model (F02, F04, F11)', async () => {
    const withMeta = await sharp(PNG)
      .withMetadata({ exif: { IFD0: { Artist: 'someone' } } })
      .png()
      .toBuffer();
    const res = await upload(a, [
      { name: 'text', value: '帮我看看这个' },
      file(withMeta, 'IMG_0001.png', 'image/png'),
    ]);
    expect(res.statusCode).toBe(202);
    const att = res.json().message.attachments;
    expect(att).toEqual([
      {
        id: expect.any(String),
        kind: 'image',
        mime: 'image/jpeg',
        size: expect.any(Number),
        name: 'IMG_0001.png',
        pages: null,
      },
    ]);
    expect(JSON.stringify(stack.sent)).not.toContain('IMG_0001');

    // The owner can fetch it, safely typed; another student cannot.
    const own = await get(a, `/api/attachments/${att[0].id}`);
    expect(own.statusCode).toBe(200);
    expect(own.headers['content-type']).toBe('image/jpeg');
    expect(own.headers['x-content-type-options']).toBe('nosniff');
    expect((await sharp(own.rawPayload).metadata()).exif).toBeUndefined();
    expect((await get(b, `/api/attachments/${att[0].id}`)).statusCode).toBe(404);
    // The list (Library → 媒体, ADR 0044) holds the owner's file and nobody else's.
    const listA = (await get(a, '/api/attachments')).json().attachments;
    expect(listA).toEqual([expect.objectContaining({ id: att[0].id, kind: 'image', name: 'IMG_0001.png' })]);
    expect((await get(b, '/api/attachments')).json().attachments).toEqual([]);

    vision.push(extraction({ title: '数据结构实验三', due_at: '2026-11-08T22:00:00+08:00' }));
    await stack.drain();
    expect(text.calls).toHaveLength(0);
    expect(vision.calls).toHaveLength(1);
    expect(vision.calls[0]?.images).toHaveLength(1);
    expect(vision.calls[0]?.tools).toBeUndefined(); // files keep the notice-extraction path
    expect(vision.calls[0]?.user).toContain('帮我看看这个');
    expect(vision.calls[0]?.user).toContain('1 image(s) of the notice are attached');
    expect((await lastReply(a)).items.added[0].snap.title).toBe('数据结构实验三');
    const usage = await dbs.owner.db.execute(sql`select model, images from llm_usage`);
    expect(usage.rows).toEqual([{ model: 'vision-model', images: 1 }]);
  });

  it('a text PDF goes to the text model as text, without images', async () => {
    const res = await upload(a, [file(TEXT_PDF, '期中论文通知.pdf', 'application/pdf')]);
    expect(res.statusCode).toBe(202);
    expect(res.json().message.attachments[0]).toMatchObject({
      kind: 'pdf',
      mime: 'application/pdf',
      pages: 1,
    });
    text.push(extraction({ title: '期中论文', due_at: '2026-11-10T17:00:00+08:00' }));
    await stack.drain();
    expect(vision.calls).toHaveLength(0);
    expect(text.calls[0]?.images).toEqual([]);
    expect(text.calls[0]?.tools).toBeUndefined();
    expect(text.calls[0]?.user).toContain('<pdf_text name="期中论文通知.pdf">');
    expect(text.calls[0]?.user).toContain('11月10日（周一）17:00');
    const own = await get(a, `/api/attachments/${res.json().message.attachments[0].id}`);
    expect(own.headers['content-type']).toBe('application/pdf');
    expect(own.rawPayload.equals(TEXT_PDF)).toBe(true);
  });

  it('a scanned PDF falls back to page images for the vision model', async () => {
    await upload(a, [file(SCAN_PDF, 'scan.pdf', 'application/pdf')]);
    vision.push(extraction());
    await stack.drain();
    expect(vision.calls[0]?.images).toHaveLength(1);
    expect(vision.calls[0]?.user).not.toContain('<pdf_text');
  });

  it('at most 4 images per model call; skipped scanned pages are reported (ADR 0014, ADR 0017)', async () => {
    const res = await upload(a, [
      file(PNG, '1.png', 'image/png'),
      file(PNG, '2.png', 'image/png'),
      file(SCAN_3_PDF, 'scan.pdf', 'application/pdf'),
    ]);
    expect(res.statusCode).toBe(202);
    expect(res.json().message.attachments[2]).toMatchObject({ kind: 'pdf', pages: 3 });
    vision.push(extraction());
    await stack.drain();
    expect(vision.calls[0]?.images).toHaveLength(4);
    expect((await lastReply(a)).text).toContain('扫描版 PDF 还有 1 页没有读取');
    expect((await dbs.owner.db.execute(sql`select images from llm_usage`)).rows).toEqual([{ images: 4 }]);
  });

  it('rejects unsupported types by content, whatever the name or declared type (ADR 0017)', async () => {
    const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(200)]);
    const heic = Buffer.concat([Buffer.from('\0\0\0\x18ftypheic'), Buffer.alloc(100)]);
    const cases: [Buffer, string, string][] = [
      [docx, '通知.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      [docx, '伪装.pdf', 'application/pdf'],
      [heic, 'IMG.HEIC', 'image/heic'],
      [Buffer.from('just text'), 'fake.png', 'image/png'],
    ];
    for (const [bytes, name, type] of cases) {
      const res = await upload(a, [file(bytes, name, type)]);
      expect(res.statusCode, name).toBe(400);
      expect(res.json(), name).toEqual({ error: 'unsupported_file_type' });
    }
    expect(await count('messages')).toBe(0);
    expect(await count('attachments')).toBe(0);
  });

  it('rejects PDFs over 5 pages, oversize, too many, broken and empty uploads, storing nothing', async () => {
    expect((await upload(a, [file(SIX_PDF, 'six.pdf', 'application/pdf')])).json()).toEqual({
      error: 'pdf_too_many_pages',
    });
    const big = Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024)]);
    const tooBig = await upload(a, [file(big, 'big.png', 'image/png')]);
    expect(tooBig.statusCode).toBe(413);
    expect(tooBig.json()).toEqual({ error: 'file_too_large' });
    const five = Array.from({ length: 5 }, (_, i) => file(PNG, `${i}.png`, 'image/png'));
    expect((await upload(a, five)).json()).toEqual({ error: 'too_many_files' });
    const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]);
    expect((await upload(a, [file(broken, 'x.jpg', 'image/jpeg')])).json()).toEqual({
      error: 'file_unreadable',
    });
    expect((await upload(a, [file(TEXT_PDF.subarray(0, 300), 'cut.pdf', 'application/pdf')])).json()).toEqual(
      {
        error: 'file_unreadable',
      },
    );
    expect((await upload(a, [{ name: 'text', value: '   ' }])).json()).toEqual({ error: 'empty_message' });
    expect(await count('messages')).toBe(0);
    expect(await count('attachments')).toBe(0);
    expect(stack.sent).toHaveLength(0);
  });

  it('the same screenshot sent twice is one message; the same text with a new file is not (F06)', async () => {
    const first = await upload(a, [file(PNG, 'a.png', 'image/png')]);
    const again = await upload(a, [file(PNG, 'renamed.png', 'image/png')]);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ duplicate: true, message: { id: first.json().message.id } });
    const withText = await upload(a, [{ name: 'text', value: '再看下' }, file(PNG, 'a.png', 'image/png')]);
    expect(withText.json().duplicate).toBe(false);
    // Another student's same screenshot is their own message.
    expect((await upload(b, [file(PNG, 'a.png', 'image/png')])).json().duplicate).toBe(false);
    expect(await count('attachments')).toBe(3);
  });

  it("B cannot read A's attachments; ids that do not exist are 404; bad ids are 400", async () => {
    const id = (await upload(a, [file(TEXT_PDF, 'n.pdf', 'application/pdf')])).json().message.attachments[0]
      .id;
    expect((await get(b, `/api/attachments/${id}`)).statusCode).toBe(404);
    expect((await get(a, '/api/attachments/00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    expect((await get(a, '/api/attachments/..%2F..%2Fetc%2Fpasswd')).statusCode).toBe(400);
    expect((await get(b, '/api/conversation')).json().messages).toEqual([]);
  });

  it('an upload counts once against the daily cap, like a text message (ADR 0014)', async () => {
    await upload(a, [file(PNG, 'a.png', 'image/png'), file(TEXT_PDF, 'n.pdf', 'application/pdf')]);
    vision.push('bad json', extraction());
    await stack.drain();
    expect(vision.calls).toHaveLength(2);
    expect((await get(a, '/api/usage')).json().day.used).toBe(1);
    expect(vision.calls[0]?.user).toContain('<pdf_text');
    expect(vision.calls[0]?.images).toHaveLength(1);
  });
});
