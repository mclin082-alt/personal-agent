// Public entry point of the understanding module (F04, F13): notice → proposal, metered and capped.

export { AGENT_SYSTEM_PROMPT, type ChatAgentHostOptions, createChatAgentHost } from './agent-tools.ts';
export { createDocumentWriter, type DocumentWriter } from './document.ts';
export { buildModelInput, type InputAttachment, type InputKind, type ModelInput } from './input.ts';
export { handleUnderstandingJob, registerUnderstandingJobs } from './jobs.ts';
export { EXTRACTION_SYSTEM_PROMPT, extractionUserPrompt, parseJsonReply } from './prompt.ts';
export { createRecall, type Recall } from './recall.ts';
export { registerUsageRoutes } from './routes.ts';
export {
  createUnderstanding,
  type ProcessOutcome,
  type Understanding,
  type UnderstandingOptions,
} from './service.ts';
