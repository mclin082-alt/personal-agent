// Public entry point of the inbox module (F02, F06): one conversation per student.
export { registerInboxRoutes } from './routes.ts';
export type { StoredAttachment } from './service.ts';
export {
  CHANNEL_DELIVER_QUEUE,
  type ChannelDeliverJob,
  type ChannelOrigin,
  contentHash,
  createInbox,
  type Inbox,
  UNDERSTANDING_QUEUE,
  type UnderstandingJob,
} from './service.ts';
export { type PreparedFile, prepareFiles, type RawFile } from './uploads.ts';
