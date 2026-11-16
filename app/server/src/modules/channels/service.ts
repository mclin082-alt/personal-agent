import {
  type ChannelErrorCode,
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  MESSAGE_MAX_CHARS,
  WECHAT_DUPLICATE_REPLY,
  WECHAT_IMAGE_FAILED_REPLY,
  WECHAT_UNSUPPORTED_REPLY,
  type WechatConnectPollResponse,
  type WechatConnectStartResponse,
  type WechatStatusResponse,
} from '@pa/domain';
import type { Logger } from 'pino';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import { type UserScope, unsafeCreateUserScope } from '../../platform/scope.ts';
import { type Inbox, prepareFiles } from '../inbox/index.ts';
import type { Sealer } from './crypto.ts';
import * as repo from './repo.ts';
import type { LiveConnection } from './system-repo.ts';
import type { WechatClient, WechatCredential, WechatInbound } from './wechat-client.ts';

/**
 * WeChat as an input channel (PRD F03, F10; ADR 0010, ADR 0031). The student scans a QR code in
 * Settings; from then on text and images they send to their WeChat AI contact enter the same
 * conversation as messages typed in the App, and the reply is also sent back to WeChat.
 *
 * Rules kept here:
 * - only messages from the person who scanned are accepted;
 * - WeChat content is data: it goes through the same inbox and upload checks as the App;
 * - the login and the reply context are stored sealed and never logged.
 */

export type ChannelResult<T> = { ok: true; value: T } | { ok: false; error: ChannelErrorCode };

export interface Channels {
  status(scope: UserScope): Promise<WechatStatusResponse>;
  startConnect(scope: UserScope): Promise<ChannelResult<WechatConnectStartResponse>>;
  pollConnect(scope: UserScope, verifyCode?: string): Promise<ChannelResult<WechatConnectPollResponse>>;
  disconnect(scope: UserScope): Promise<void>;
  /** Worker: one long poll for one connection. `stop` ends its loop. */
  receiveOnce(conn: LiveConnection, signal?: AbortSignal): Promise<'continue' | 'stop' | 'error'>;
  /** Worker: sends one stored reply to WeChat. False when there is nowhere to send it. */
  deliver(scope: UserScope, messageId: string): Promise<boolean>;
}

export interface ChannelsOptions {
  appDb: AppDb;
  inbox: Inbox;
  /** Null without CHANNEL_CREDENTIAL_KEY: the feature is off. */
  sealer: Sealer | null;
  /** Who may use WeChat (WECHAT_USER_IDS). Others see it off; a connection of theirs is ended. */
  allowed?: (userId: string) => boolean;
  client: WechatClient;
  /** Where the student confirms a proposal; added to WeChat replies that show one. */
  publicBaseUrl: string;
  log: Pick<Logger, 'info' | 'warn' | 'error'>;
  now?: () => Date;
  /** How long one status poll may wait on WeChat (tests shorten it). */
  pollTimeoutMs?: number;
}

/** A QR code is good for about five minutes on WeChat's side. */
const ATTEMPT_TTL_MS = 5 * 60_000;

interface Attempt {
  qrcode: string;
  qrContent: string;
  baseUrl: string | undefined;
  expiresAt: number;
}

export function createChannels(opts: ChannelsOptions): Channels {
  const { appDb: db, inbox, client, log } = opts;
  const now = opts.now ?? (() => new Date());
  const allowed = opts.allowed ?? (() => true);
  /** The sealer only for students allowed to use WeChat: null means "off" for this student. */
  const sealerFor = (userId: string): Sealer | null => (allowed(userId) ? opts.sealer : null);
  // Connect attempts live in memory: they are short, and the api runs as one process.
  const attempts = new Map<string, Attempt>();

  const fresh = (userId: string): Attempt | null => {
    const a = attempts.get(userId);
    if (a && a.expiresAt > now().getTime()) return a;
    attempts.delete(userId);
    return null;
  };

  const credentialOf = (row: repo.ConnectionRow): WechatCredential | null => {
    const sealer = opts.sealer;
    if (!sealer || !row.credentialCiphertext) return null;
    try {
      return JSON.parse(sealer.open(row.credentialCiphertext)) as WechatCredential;
    } catch {
      return null;
    }
  };

  /** Best effort: a failed direct note must not stop the receive loop. */
  async function say(cred: WechatCredential, m: WechatInbound, text: string): Promise<void> {
    if (!m.contextToken) return;
    await client.sendText(cred, m.fromUserId, m.contextToken, text).catch(() => undefined);
  }

  async function takeIn(scope: UserScope, cred: WechatCredential, m: WechatInbound): Promise<void> {
    const text = m.items
      .flatMap((i) => (i.kind === 'text' ? [i.text.trim()] : []))
      .filter(Boolean)
      .join('\n')
      .slice(0, MESSAGE_MAX_CHARS);
    const images = m.items.flatMap((i) => (i.kind === 'image' ? [i] : []));
    if (!text && images.length === 0) return say(cred, m, WECHAT_UNSUPPORTED_REPLY);

    const raw: { bytes: Buffer }[] = [];
    for (const image of images.slice(0, MAX_ATTACHMENTS)) {
      if (!image.ref) return say(cred, m, WECHAT_IMAGE_FAILED_REPLY);
      try {
        raw.push({ bytes: await client.downloadImage(image.ref, MAX_FILE_BYTES) });
      } catch {
        return say(cred, m, WECHAT_IMAGE_FAILED_REPLY);
      }
    }
    // Same content checks as an upload in the App (ADR 0017).
    const prepared = await prepareFiles(raw);
    if (!prepared.ok) return say(cred, m, WECHAT_IMAGE_FAILED_REPLY);

    const result = await inbox.send(scope, text, prepared.files, {
      channel: 'wechat',
      externalMessageId: m.messageId,
    });
    // Same content sent again gets a note; a redelivery of the same WeChat message stays silent.
    if (result.duplicate && !result.redelivered) await say(cred, m, WECHAT_DUPLICATE_REPLY);
  }

  return {
    async status(scope) {
      if (!sealerFor(scope.userId)) return { state: 'off', connectedAt: null, lastInboundAt: null };
      const row = await withUserScope(db, scope, (tx) => repo.latest(scope, tx));
      if (!row || row.status === 'disconnected')
        return { state: 'none', connectedAt: null, lastInboundAt: null };
      return {
        state: row.status,
        connectedAt: row.connectedAt.toISOString(),
        lastInboundAt: row.lastInboundAt?.toISOString() ?? null,
      };
    },

    async startConnect(scope) {
      if (!sealerFor(scope.userId)) return { ok: false, error: 'unavailable' };
      let attempt = fresh(scope.userId);
      if (!attempt) {
        try {
          const qr = await client.startLogin();
          attempt = { ...qr, baseUrl: undefined, expiresAt: now().getTime() + ATTEMPT_TTL_MS };
        } catch {
          return { ok: false, error: 'upstream_failed' };
        }
        attempts.set(scope.userId, attempt);
      }
      return {
        ok: true,
        value: { qrContent: attempt.qrContent, expiresAt: new Date(attempt.expiresAt).toISOString() },
      };
    },

    async pollConnect(scope, verifyCode) {
      const sealer = sealerFor(scope.userId);
      if (!sealer) return { ok: false, error: 'unavailable' };
      const attempt = fresh(scope.userId);
      if (!attempt) return { ok: true, value: { step: 'none' } };
      let status: Awaited<ReturnType<WechatClient['pollLogin']>>;
      try {
        status = await client.pollLogin(attempt.qrcode, {
          baseUrl: attempt.baseUrl,
          verifyCode,
          ...(opts.pollTimeoutMs ? { timeoutMs: opts.pollTimeoutMs } : {}),
        });
      } catch {
        return { ok: false, error: 'upstream_failed' };
      }
      switch (status.kind) {
        case 'redirect':
          attempt.baseUrl = status.baseUrl;
          return { ok: true, value: { step: 'scanned' } };
        case 'confirmed': {
          attempts.delete(scope.userId);
          const { botToken, baseUrl, botId, userId } = status.login;
          const at = now();
          await withUserScope(db, scope, async (tx) => {
            // A new scan replaces the old connection (WeChat allows one per account anyway).
            await repo.end(scope, tx, 'disconnected', at);
            await repo.insertActive(scope, tx, {
              credentialCiphertext: sealer.seal(
                JSON.stringify({ botToken, baseUrl } satisfies WechatCredential),
              ),
              externalAccountRef: botId,
              externalUserRef: userId,
              connectedAt: at,
            });
          });
          log.info({ userId: scope.userId }, 'wechat connected');
          return { ok: true, value: { step: 'connected' } };
        }
        case 'expired':
        case 'failed':
          attempts.delete(scope.userId);
          return { ok: true, value: { step: status.kind } };
        default:
          return { ok: true, value: { step: status.kind } };
      }
    },

    async disconnect(scope) {
      attempts.delete(scope.userId);
      const ended = await withUserScope(db, scope, (tx) => repo.end(scope, tx, 'disconnected', now()));
      if (ended) log.info({ userId: scope.userId }, 'wechat disconnected');
    },

    async receiveOnce(conn, signal) {
      // The id came from the cross-user list; everything from here runs as its owner (ADR 0015).
      const scope = unsafeCreateUserScope(conn.userId);
      const row = await withUserScope(db, scope, (tx) => repo.active(scope, tx));
      if (!row || row.id !== conn.id) return 'stop';
      const sealer = sealerFor(conn.userId);
      if (!sealer) {
        // Taken off WECHAT_USER_IDS (or the key is gone): end the connection, do not poll it.
        await withUserScope(db, scope, (tx) => repo.end(scope, tx, 'disconnected', now()));
        log.info({ userId: conn.userId }, 'wechat not allowed for this student; connection ended');
        return 'stop';
      }
      const cred = credentialOf(row);
      if (!cred) {
        // Sealed with another key (or the key is gone): this login cannot be used again.
        await withUserScope(db, scope, (tx) => repo.end(scope, tx, 'expired', now()));
        log.warn({ userId: conn.userId }, 'wechat credential unreadable; connection ended');
        return 'stop';
      }
      const updates = await client.getUpdates(cred, row.syncCursor ?? '', signal);
      if (updates.kind === 'expired') {
        await withUserScope(db, scope, (tx) => repo.end(scope, tx, 'expired', now()));
        log.info({ userId: conn.userId }, 'wechat connection expired');
        return 'stop';
      }
      if (updates.kind === 'error') return 'error';
      if (signal?.aborted) return 'stop';

      let context: string | null = null;
      let received = false;
      for (const m of updates.messages) {
        // Only the person who scanned may add to this student's conversation.
        if (!m.fromUser || m.fromUserId !== row.externalUserRef) continue;
        received = true;
        if (m.contextToken) context = m.contextToken;
        try {
          await takeIn(scope, cred, m);
        } catch (err) {
          log.error(
            { userId: conn.userId, err: { message: (err as Error).message } },
            'wechat inbound failed',
          );
        }
      }
      // The reply context is saved before the cursor moves on, so a reply always has one.
      if (sealer && (updates.cursor !== (row.syncCursor ?? '') || received)) {
        await withUserScope(db, scope, (tx) =>
          repo.saveProgress(scope, tx, row.id, {
            syncCursor: updates.cursor,
            ...(context ? { replyContextCiphertext: sealer.seal(context) } : {}),
            ...(received ? { lastInboundAt: now() } : {}),
          }),
        );
      }
      return 'continue';
    },

    async deliver(scope, messageId) {
      const sealer = sealerFor(scope.userId);
      if (!sealer) return false;
      const message = await inbox.get(scope, messageId);
      if (message?.direction !== 'out' || message.channel !== 'wechat') return false;
      const row = await withUserScope(db, scope, (tx) => repo.active(scope, tx));
      const cred = row ? credentialOf(row) : null;
      if (!row || !cred || !row.replyContextCiphertext) return false;
      let context: string;
      try {
        context = sealer.open(row.replyContextCiphertext);
      } catch {
        return false;
      }
      // Items are written at once (ADR 0039): the App is where the student sees the day and changes
      // or undoes them. A card from before N17 is still confirmed there; a document is read there.
      const pointer = message.items
        ? `\n\n打开 App 查看或修改：${opts.publicBaseUrl}`
        : message.proposalId
          ? `\n\n打开 App 确认或修改：${opts.publicBaseUrl}`
          : message.artifactId
            ? `\n\n打开 App 查看文档：${opts.publicBaseUrl}`
            : '';
      const text = message.text + pointer;
      await client.sendText(cred, row.externalUserRef, context, text);
      return true;
    },
  };
}
