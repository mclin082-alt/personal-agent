// Public entry point of the inbox module (F02, F06): one conversation per student.
export { registerInboxRoutes } from './routes.ts';
export {
  contentHash,
  createInbox,
  type Inbox,
  UNDERSTANDING_QUEUE,
  type UnderstandingJob,
} from './service.ts';
