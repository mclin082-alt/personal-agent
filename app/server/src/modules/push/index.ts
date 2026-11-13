// Public entry point of the push module: Web Push sending (ADR 0035).
export {
  createPush,
  isGoneStatus,
  isPushEndpoint,
  type Push,
  type PushPayload,
  type PushSend,
  type PushTarget,
  type VapidKeys,
  vapidKeys,
} from './service.ts';
