import { z } from 'zod';

/**
 * WeChat as an input channel (PRD F03, ADR 0010, ADR 0031). The student connects their own
 * WeChat by scanning a QR code; text and images sent to the AI contact enter the same
 * conversation as messages sent in the App.
 */

/** What Settings shows. `expired` = WeChat ended the connection; the student scans again. */
export const WECHAT_CONNECTION_STATES = ['off', 'none', 'active', 'expired'] as const;

export const wechatStatusResponseSchema = z.object({
  /** `off`: this server has no channel key, so the feature is not offered. */
  state: z.enum(WECHAT_CONNECTION_STATES),
  connectedAt: z.iso.datetime().nullable(),
  lastInboundAt: z.iso.datetime().nullable(),
});
export type WechatStatusResponse = z.infer<typeof wechatStatusResponseSchema>;

export const wechatConnectStartResponseSchema = z.object({
  /** Text to render as a QR code; on a phone the same link opens in WeChat. */
  qrContent: z.string().min(1),
  expiresAt: z.iso.datetime(),
});
export type WechatConnectStartResponse = z.infer<typeof wechatConnectStartResponseSchema>;

/**
 * One poll of a running connect attempt. `need_code`: WeChat shows digits the student types
 * into our page. `none`: no attempt is running (never started, or it timed out).
 */
export const WECHAT_CONNECT_STEPS = [
  'none',
  'waiting',
  'scanned',
  'need_code',
  'connected',
  'expired',
  'failed',
] as const;
export const wechatConnectPollResponseSchema = z.object({ step: z.enum(WECHAT_CONNECT_STEPS) });
export type WechatConnectPollResponse = z.infer<typeof wechatConnectPollResponseSchema>;

export const wechatConnectPollRequestSchema = z.object({
  verifyCode: z
    .string()
    .trim()
    .regex(/^\d{1,8}$/)
    .optional(),
});

export const channelErrorCodes = ['invalid_request', 'unavailable', 'upstream_failed'] as const;
export type ChannelErrorCode = (typeof channelErrorCodes)[number];

/** Replies WeChat gets for content we do not take (owner decision 2026-11-11: text and images only). */
export const WECHAT_UNSUPPORTED_REPLY = '目前只能处理文字和图片。请把通知的文字或截图发给我。';
export const WECHAT_IMAGE_FAILED_REPLY = '这张图片没有收下来，请再发一次，或者改发文字。';
export const WECHAT_DUPLICATE_REPLY = '这条之前已经收到过了，任务列表里可以看到处理结果。';
