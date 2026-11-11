// Public entry point of the channels module (PRD F03, F10; ADR 0031): WeChat as an input
// channel. Connect by QR code, receive text and images, reply, disconnect.
import type { Jobs } from '../../platform/jobs.ts';
import { unsafeCreateUserScope } from '../../platform/scope.ts';
import { CHANNEL_DELIVER_QUEUE, type ChannelDeliverJob } from '../inbox/index.ts';
import type { Channels } from './service.ts';

export { createSealer, type Sealer } from './crypto.ts';
export { type ChannelManager, startChannelManager } from './manager.ts';
export { registerChannelRoutes } from './routes.ts';
export { type Channels, type ChannelsOptions, createChannels } from './service.ts';
export { type ChannelsSystemRepo, createChannelsSystemRepo, type LiveConnection } from './system-repo.ts';
export {
  createWechatClient,
  type WechatClient,
  type WechatCredential,
  type WechatInbound,
  type WechatLoginStatus,
  type WechatUpdates,
} from './wechat-client.ts';

/** Worker: replies to WeChat messages are sent from a queue, so a WeChat outage is retried. */
export async function registerChannelJobs(jobs: Jobs, channels: Channels): Promise<void> {
  await jobs.createQueue(CHANNEL_DELIVER_QUEUE, { retryLimit: 3, retryDelay: 5, retryBackoff: true });
  await jobs.work<ChannelDeliverJob>(CHANNEL_DELIVER_QUEUE, async (batch) => {
    for (const job of batch) {
      await channels.deliver(unsafeCreateUserScope(job.data.userId), job.data.messageId);
    }
  });
}
