import { createDecipheriv, randomBytes, randomUUID } from 'node:crypto';

/**
 * Client for WeChat's personal AI-contact channel (the "iLink bot" HTTP API). The wire format
 * follows Tencent's own open-source channel plugin, @tencent-weixin/openclaw-weixin 2.4.10
 * (MIT), read on 2026-11-11; see docs/research/wechat-ai-channel-protocol.md.
 *
 * One login per student: scanning the QR code yields a bot token for that student's AI contact.
 * Receiving is a long poll with a cursor; a reply needs the context token of the message it
 * answers. Nothing here logs a token, a context token or message content.
 */

export const WECHAT_DEFAULT_BASE_URL = 'https://ilinkai.weixin.qq.com';
const CDN_BASE_URL = 'https://novac2c.cdn.weixin.qq.com/c2c';
/** The plugin version whose wire format this client speaks. */
const PROTOCOL_VERSION = '2.4.10';
const CLIENT_VERSION = String((2 << 16) | (4 << 8) | 10);
const BOT_TYPE = '3';
const SESSION_EXPIRED = -14;
const LONG_POLL_MS = 35_000;
const API_TIMEOUT_MS = 15_000;

/** Hosts the server may tell us to use. Anything else is refused, so a reply cannot aim us elsewhere. */
const API_HOST_SUFFIXES = ['.weixin.qq.com'];
const CDN_HOST_SUFFIXES = ['.weixin.qq.com', '.qq.com', '.qpic.cn', '.wechat.com'];

function allowedUrl(raw: string, suffixes: readonly string[]): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return suffixes.some((s) => url.hostname.endsWith(s)) ? url : null;
  } catch {
    return null;
  }
}

/** The login a scan yields. Stored sealed; never leaves the channels module. */
export interface WechatCredential {
  readonly botToken: string;
  readonly baseUrl: string;
}

export interface WechatLogin extends WechatCredential {
  readonly botId: string;
  /** The WeChat-side id of the student who scanned. */
  readonly userId: string;
}

export type WechatLoginStatus =
  | { readonly kind: 'waiting' | 'scanned' | 'need_code' | 'expired' | 'failed' }
  /** Keep polling, on this host. */
  | { readonly kind: 'redirect'; readonly baseUrl: string }
  | { readonly kind: 'confirmed'; readonly login: WechatLogin };

export interface WechatImageRef {
  readonly url: string;
  /** Null when the image is not encrypted. */
  readonly aesKey: Buffer | null;
}

export type WechatItem =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'image'; readonly ref: WechatImageRef | null }
  | { readonly kind: 'unsupported' };

export interface WechatInbound {
  readonly messageId: string;
  readonly fromUserId: string;
  readonly contextToken: string | null;
  /** False for the bot's own messages and for anything from a group. */
  readonly fromUser: boolean;
  readonly items: readonly WechatItem[];
}

export type WechatUpdates =
  | {
      readonly kind: 'ok';
      readonly messages: readonly WechatInbound[];
      readonly cursor: string;
    }
  /** WeChat ended this login; the student has to scan again. */
  | { readonly kind: 'expired' }
  | { readonly kind: 'error' };

export interface WechatClient {
  startLogin(): Promise<{ qrcode: string; qrContent: string }>;
  pollLogin(
    qrcode: string,
    opts: { baseUrl?: string | undefined; verifyCode?: string | undefined; timeoutMs?: number },
  ): Promise<WechatLoginStatus>;
  getUpdates(cred: WechatCredential, cursor: string, signal?: AbortSignal): Promise<WechatUpdates>;
  sendText(cred: WechatCredential, toUserId: string, contextToken: string, text: string): Promise<void>;
  /** Downloads and decrypts one image; refuses more than maxBytes. */
  downloadImage(ref: WechatImageRef, maxBytes: number): Promise<Buffer>;
}

export class WechatApiError extends Error {
  override readonly name = 'WechatApiError';
}

type FetchLike = typeof fetch;

// --- wire shapes (only the fields used) ---

interface WireMedia {
  encrypt_query_param?: string;
  aes_key?: string;
  full_url?: string;
}
interface WireItem {
  type?: number;
  text_item?: { text?: string };
  image_item?: { media?: WireMedia; aeskey?: string };
}
interface WireMessage {
  message_id?: string;
  from_user_id?: string;
  group_id?: string;
  message_type?: number;
  item_list?: WireItem[];
  context_token?: string;
}
interface WireUpdates {
  ret?: number;
  errcode?: number;
  msgs?: WireMessage[];
  get_updates_buf?: string;
}

/**
 * message_id is a uint64 on the wire and would lose digits in JSON.parse; quote it first.
 * Only a `"message_id": <digits>` property is rewritten.
 */
export function parseLossless(raw: string): unknown {
  return JSON.parse(raw.replace(/("message_id"\s*:\s*)(-?\d+)/g, '$1"$2"'));
}

/** aes_key is base64 of either the 16 raw bytes or their 32-character hex form. */
export function parseMediaKey(aesKeyBase64: string): Buffer | null {
  const decoded = Buffer.from(aesKeyBase64, 'base64');
  if (decoded.length === 16) return decoded;
  const ascii = decoded.toString('ascii');
  return decoded.length === 32 && /^[0-9a-fA-F]{32}$/.test(ascii) ? Buffer.from(ascii, 'hex') : null;
}

function imageRef(item: WireItem): WechatImageRef | null {
  const img = item.image_item;
  const media = img?.media;
  if (!media) return null;
  const full = media.full_url ? allowedUrl(media.full_url, CDN_HOST_SUFFIXES) : null;
  const url =
    full?.toString() ??
    (media.encrypt_query_param
      ? `${CDN_BASE_URL}/download?encrypted_query_param=${encodeURIComponent(media.encrypt_query_param)}`
      : null);
  if (!url) return null;
  let aesKey: Buffer | null = null;
  if (img?.aeskey) {
    if (!/^[0-9a-fA-F]{32}$/.test(img.aeskey)) return null;
    aesKey = Buffer.from(img.aeskey, 'hex');
  } else if (media.aes_key) {
    aesKey = parseMediaKey(media.aes_key);
    if (!aesKey) return null;
  }
  return { url, aesKey };
}

export function toInbound(m: WireMessage): WechatInbound | null {
  if (!m.message_id || !m.from_user_id) return null;
  const items: WechatItem[] = (m.item_list ?? []).map((item) => {
    if (item.type === 1) return { kind: 'text', text: item.text_item?.text ?? '' };
    if (item.type === 2) return { kind: 'image', ref: imageRef(item) };
    return { kind: 'unsupported' };
  });
  return {
    messageId: String(m.message_id),
    fromUserId: m.from_user_id,
    contextToken: m.context_token ?? null,
    fromUser: m.message_type === 1 && !m.group_id,
    items,
  };
}

export function createWechatClient(opts: { baseUrl?: string; fetch?: FetchLike } = {}): WechatClient {
  const doFetch = opts.fetch ?? fetch;
  const loginBase = opts.baseUrl ?? WECHAT_DEFAULT_BASE_URL;
  const baseInfo = { channel_version: PROTOCOL_VERSION, bot_agent: 'PersonalAgent/0.1' };

  const commonHeaders = { 'iLink-App-Id': 'bot', 'iLink-App-ClientVersion': CLIENT_VERSION };
  const postHeaders = (token?: string) => ({
    ...commonHeaders,
    'Content-Type': 'application/json',
    AuthorizationType: 'ilink_bot_token',
    // Random per request, as the reference client does.
    'X-WECHAT-UIN': Buffer.from(String(randomBytes(4).readUInt32BE(0))).toString('base64'),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });

  /** The login host is ours to configure (tests); a host WeChat names must be a WeChat host. */
  const apiBase = (raw: string): string => {
    if (raw === loginBase) return raw;
    const url = allowedUrl(raw, API_HOST_SUFFIXES);
    if (!url) throw new WechatApiError('refused api host');
    return url.origin;
  };

  async function request(
    label: string,
    url: string,
    init: RequestInit,
    timeoutMs: number,
    outer?: AbortSignal,
  ): Promise<string | 'timeout'> {
    const signals = [AbortSignal.timeout(timeoutMs), ...(outer ? [outer] : [])];
    let res: Response;
    try {
      res = await doFetch(url, { ...init, signal: AbortSignal.any(signals) });
    } catch (err) {
      const name = (err as Error).name;
      if (name === 'TimeoutError' || name === 'AbortError') return 'timeout';
      throw new WechatApiError(`${label}: network error`);
    }
    if (!res.ok) throw new WechatApiError(`${label}: http ${res.status}`);
    return res.text();
  }

  const post = (
    label: string,
    base: string,
    path: string,
    body: object,
    o: { token?: string; timeoutMs?: number; signal?: AbortSignal } = {},
  ) =>
    request(
      label,
      `${apiBase(base)}/${path}`,
      { method: 'POST', headers: postHeaders(o.token), body: JSON.stringify(body) },
      o.timeoutMs ?? API_TIMEOUT_MS,
      o.signal,
    );

  return {
    async startLogin() {
      const raw = await post('get_bot_qrcode', loginBase, `ilink/bot/get_bot_qrcode?bot_type=${BOT_TYPE}`, {
        local_token_list: [],
      });
      if (raw === 'timeout') throw new WechatApiError('get_bot_qrcode: timeout');
      const r = JSON.parse(raw) as { qrcode?: string; qrcode_img_content?: string };
      if (!r.qrcode || !r.qrcode_img_content) throw new WechatApiError('get_bot_qrcode: no code');
      return { qrcode: r.qrcode, qrContent: r.qrcode_img_content };
    },

    async pollLogin(qrcode, o) {
      let path = `ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`;
      if (o.verifyCode) path += `&verify_code=${encodeURIComponent(o.verifyCode)}`;
      const raw = await request(
        'get_qrcode_status',
        `${apiBase(o.baseUrl ?? loginBase)}/${path}`,
        { method: 'GET', headers: commonHeaders },
        o.timeoutMs ?? LONG_POLL_MS,
      );
      if (raw === 'timeout') return { kind: 'waiting' };
      const r = JSON.parse(raw) as {
        status?: string;
        bot_token?: string;
        ilink_bot_id?: string;
        ilink_user_id?: string;
        baseurl?: string;
        redirect_host?: string;
      };
      switch (r.status) {
        case 'wait':
          return { kind: 'waiting' };
        case 'scaned':
          return { kind: 'scanned' };
        case 'need_verifycode':
          return { kind: 'need_code' };
        case 'expired':
        case 'verify_code_blocked':
          return { kind: 'expired' };
        case 'scaned_but_redirect': {
          const url = r.redirect_host ? allowedUrl(`https://${r.redirect_host}`, API_HOST_SUFFIXES) : null;
          return url ? { kind: 'redirect', baseUrl: url.origin } : { kind: 'scanned' };
        }
        case 'confirmed': {
          if (!r.bot_token || !r.ilink_bot_id || !r.ilink_user_id) return { kind: 'failed' };
          const base = r.baseurl ? allowedUrl(r.baseurl, API_HOST_SUFFIXES) : null;
          return {
            kind: 'confirmed',
            login: {
              botToken: r.bot_token,
              baseUrl: base?.origin ?? loginBase,
              botId: r.ilink_bot_id,
              userId: r.ilink_user_id,
            },
          };
        }
        default:
          // binded_redirect (already bound elsewhere) and anything new: no login was issued.
          return { kind: 'failed' };
      }
    },

    async getUpdates(cred, cursor, signal) {
      let raw: string | 'timeout';
      try {
        raw = await post(
          'getupdates',
          cred.baseUrl,
          'ilink/bot/getupdates',
          { get_updates_buf: cursor, base_info: baseInfo },
          { token: cred.botToken, timeoutMs: LONG_POLL_MS + 5_000, ...(signal ? { signal } : {}) },
        );
      } catch {
        return { kind: 'error' };
      }
      // A long poll that ends without news is the normal quiet case.
      if (raw === 'timeout') return { kind: 'ok', messages: [], cursor };
      let r: WireUpdates;
      try {
        r = parseLossless(raw) as WireUpdates;
      } catch {
        return { kind: 'error' };
      }
      if (r.errcode === SESSION_EXPIRED || r.ret === SESSION_EXPIRED) return { kind: 'expired' };
      if ((r.ret ?? 0) !== 0 || (r.errcode ?? 0) !== 0) return { kind: 'error' };
      return {
        kind: 'ok',
        messages: (r.msgs ?? []).flatMap((m) => toInbound(m) ?? []),
        cursor: r.get_updates_buf ?? cursor,
      };
    },

    async sendText(cred, toUserId, contextToken, text) {
      const raw = await post(
        'sendmessage',
        cred.baseUrl,
        'ilink/bot/sendmessage',
        {
          msg: {
            from_user_id: '',
            to_user_id: toUserId,
            client_id: `pa-${randomUUID()}`,
            message_type: 2,
            message_state: 2,
            item_list: [{ type: 1, text_item: { text } }],
            context_token: contextToken,
          },
          base_info: baseInfo,
        },
        { token: cred.botToken },
      );
      if (raw === 'timeout') throw new WechatApiError('sendmessage: timeout');
      const r = parseLossless(raw) as { ret?: number };
      if (r.ret) throw new WechatApiError(`sendmessage: ret ${r.ret}`);
    },

    async downloadImage(ref, maxBytes) {
      if (!allowedUrl(ref.url, CDN_HOST_SUFFIXES)) throw new WechatApiError('image: refused host');
      let res: Response;
      try {
        res = await doFetch(ref.url, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
      } catch {
        throw new WechatApiError('image: network error');
      }
      if (!res.ok || !res.body) throw new WechatApiError(`image: http ${res.status}`);
      // Encrypted bytes are padded to the next 16; stop reading once the cap is passed.
      const cap = maxBytes + 16;
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of res.body) {
        size += chunk.byteLength;
        if (size > cap) throw new WechatApiError('image: too large');
        chunks.push(Buffer.from(chunk));
      }
      const bytes = Buffer.concat(chunks);
      if (!ref.aesKey) return bytes;
      try {
        const d = createDecipheriv('aes-128-ecb', ref.aesKey, null);
        return Buffer.concat([d.update(bytes), d.final()]);
      } catch {
        throw new WechatApiError('image: cannot decrypt');
      }
    },
  };
}
