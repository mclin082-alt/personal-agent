import { createCipheriv } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createSealer } from './crypto.ts';
import { createWechatClient, parseLossless, parseMediaKey, toInbound } from './wechat-client.ts';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

function recorder(reply: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return reply(String(url), init);
  }) as typeof fetch;
  return { calls, fetchFn };
}

const cred = { botToken: 'tok-1', baseUrl: 'https://ilinkai.weixin.qq.com' };

describe('sealer', () => {
  const key = Buffer.alloc(32, 7).toString('base64');
  it('opens what it sealed, and each seal differs', () => {
    const s = createSealer(key);
    const a = s.seal('secret');
    expect(a).not.toContain('secret');
    expect(s.seal('secret')).not.toBe(a);
    expect(s.open(a)).toBe('secret');
  });
  it('refuses another key, a changed value and a short key', () => {
    const sealed = createSealer(key).seal('secret');
    expect(() => createSealer(Buffer.alloc(32, 8).toString('base64')).open(sealed)).toThrow();
    expect(() => createSealer(key).open(`${sealed.slice(0, -4)}AAAA`)).toThrow();
    expect(() => createSealer('c2hvcnQ=')).toThrow();
  });
});

describe('wire parsing', () => {
  it('keeps every digit of a 64-bit message id', () => {
    const r = parseLossless('{"msgs":[{"message_id": 7451234567890123457,"x":"message_id: 5"}]}') as {
      msgs: { message_id: string; x: string }[];
    };
    expect(r.msgs[0]?.message_id).toBe('7451234567890123457');
    expect(r.msgs[0]?.x).toBe('message_id: 5');
  });

  it('reads both encodings of a media key', () => {
    const raw = Buffer.alloc(16, 3);
    expect(parseMediaKey(raw.toString('base64'))).toEqual(raw);
    expect(parseMediaKey(Buffer.from(raw.toString('hex')).toString('base64'))).toEqual(raw);
    expect(parseMediaKey('AAAA')).toBeNull();
  });

  it('maps text, image and other items; marks bot and group messages', () => {
    const m = toInbound({
      message_id: '9',
      from_user_id: 'u@im.wechat',
      message_type: 1,
      context_token: 'ctx',
      item_list: [
        { type: 1, text_item: { text: 'hi' } },
        { type: 2, image_item: { aeskey: '00'.repeat(16), media: { encrypt_query_param: 'p q' } } },
        { type: 2, image_item: { media: { full_url: 'https://evil.example/x', aes_key: 'AAAA' } } },
        { type: 3 },
      ],
    });
    expect(m?.fromUser).toBe(true);
    expect(m?.items.map((i) => i.kind)).toEqual(['text', 'image', 'image', 'unsupported']);
    const first = m?.items[1];
    expect(first?.kind === 'image' && first.ref?.url).toBe(
      'https://novac2c.cdn.weixin.qq.com/c2c/download?encrypted_query_param=p%20q',
    );
    // A download address outside WeChat's hosts is not used.
    const second = m?.items[2];
    expect(second?.kind === 'image' && second.ref).toBeNull();
    expect(toInbound({ message_id: '1', from_user_id: 'u', message_type: 2 })?.fromUser).toBe(false);
    expect(toInbound({ message_id: '1', from_user_id: 'u', message_type: 1, group_id: 'g' })?.fromUser).toBe(
      false,
    );
    expect(toInbound({ from_user_id: 'u' })).toBeNull();
  });
});

describe('wechat client', () => {
  it('asks for a QR code without a token', async () => {
    const { calls, fetchFn } = recorder(() => json({ qrcode: 'q1', qrcode_img_content: 'https://w/q1' }));
    const client = createWechatClient({ fetch: fetchFn });
    expect(await client.startLogin()).toEqual({ qrcode: 'q1', qrContent: 'https://w/q1' });
    expect(calls[0]?.url).toBe('https://ilinkai.weixin.qq.com/ilink/bot/get_bot_qrcode?bot_type=3');
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(headers['iLink-App-Id']).toBe('bot');
  });

  it('maps login states, follows only WeChat redirect hosts, and returns the login', async () => {
    const replies: object[] = [
      { status: 'wait' },
      { status: 'scaned' },
      { status: 'need_verifycode' },
      { status: 'scaned_but_redirect', redirect_host: 'sh.ilinkai.weixin.qq.com' },
      { status: 'scaned_but_redirect', redirect_host: 'evil.example' },
      {
        status: 'confirmed',
        bot_token: 't',
        ilink_bot_id: 'b',
        ilink_user_id: 'u',
        baseurl: 'https://evil.example',
      },
      { status: 'confirmed', bot_token: 't' },
      { status: 'binded_redirect' },
    ];
    const { calls, fetchFn } = recorder(() => json(replies.shift()));
    const client = createWechatClient({ fetch: fetchFn });
    const poll = () => client.pollLogin('q 1', { verifyCode: '12' });
    expect(await poll()).toEqual({ kind: 'waiting' });
    expect(calls[0]?.url).toContain('get_qrcode_status?qrcode=q%201&verify_code=12');
    expect(await poll()).toEqual({ kind: 'scanned' });
    expect(await poll()).toEqual({ kind: 'need_code' });
    expect(await poll()).toEqual({ kind: 'redirect', baseUrl: 'https://sh.ilinkai.weixin.qq.com' });
    expect(await poll()).toEqual({ kind: 'scanned' });
    // A base address outside WeChat's hosts is replaced by the default one.
    expect(await poll()).toEqual({
      kind: 'confirmed',
      login: { botToken: 't', baseUrl: 'https://ilinkai.weixin.qq.com', botId: 'b', userId: 'u' },
    });
    expect(await poll()).toEqual({ kind: 'failed' });
    expect(await poll()).toEqual({ kind: 'failed' });
    await expect(client.pollLogin('q', { baseUrl: 'https://evil.example' })).rejects.toThrow('refused');
  });

  it('receives with the token and cursor; reports expiry and errors', async () => {
    const replies: (object | number)[] = [
      { ret: 0, get_updates_buf: 'c2', msgs: [{ message_id: 5, from_user_id: 'u', message_type: 1 }] },
      { errcode: -14 },
      { ret: 1 },
      500,
    ];
    const { calls, fetchFn } = recorder(() => {
      const r = replies.shift();
      return typeof r === 'number' ? new Response('x', { status: r }) : json(r);
    });
    const client = createWechatClient({ fetch: fetchFn });
    const ok = await client.getUpdates(cred, 'c1');
    expect(ok).toMatchObject({ kind: 'ok', cursor: 'c2' });
    expect(ok.kind === 'ok' && ok.messages[0]?.messageId).toBe('5');
    expect((calls[0]?.init.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer tok-1',
    );
    expect(JSON.parse(String(calls[0]?.init.body)).get_updates_buf).toBe('c1');
    expect(await client.getUpdates(cred, 'c2')).toEqual({ kind: 'expired' });
    expect(await client.getUpdates(cred, 'c2')).toEqual({ kind: 'error' });
    expect(await client.getUpdates(cred, 'c2')).toEqual({ kind: 'error' });
  });

  it('sends a text reply with the context token', async () => {
    const { calls, fetchFn } = recorder(() => json({ ret: 0 }));
    await createWechatClient({ fetch: fetchFn }).sendText(cred, 'u', 'ctx', '你好');
    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body.msg).toMatchObject({
      to_user_id: 'u',
      context_token: 'ctx',
      message_type: 2,
      item_list: [{ type: 1, text_item: { text: '你好' } }],
    });
    const failing = recorder(() => json({ ret: -2 }));
    await expect(
      createWechatClient({ fetch: failing.fetchFn }).sendText(cred, 'u', 'c', 'x'),
    ).rejects.toThrow();
  });

  it('downloads and decrypts an image, within the size cap and only from WeChat hosts', async () => {
    const key = Buffer.alloc(16, 9);
    const plain = Buffer.from('image-bytes-0123456789');
    const c = createCipheriv('aes-128-ecb', key, null);
    const encrypted = Buffer.concat([c.update(plain), c.final()]);
    const { fetchFn } = recorder(() => new Response(encrypted));
    const client = createWechatClient({ fetch: fetchFn });
    const url = 'https://novac2c.cdn.weixin.qq.com/c2c/download?x=1';
    expect(await client.downloadImage({ url, aesKey: key }, 1000)).toEqual(plain);
    expect(await client.downloadImage({ url, aesKey: null }, 1000)).toEqual(encrypted);
    await expect(client.downloadImage({ url, aesKey: key }, 4)).rejects.toThrow('too large');
    await expect(client.downloadImage({ url, aesKey: Buffer.alloc(16, 1) }, 1000)).rejects.toThrow('decrypt');
    await expect(client.downloadImage({ url: 'https://evil.example/x', aesKey: null }, 1000)).rejects.toThrow(
      'refused',
    );
  });
});
