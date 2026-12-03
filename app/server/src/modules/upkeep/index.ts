// Public entry point of the upkeep module (ADR 0046): when a conversation goes quiet, one bounded
// pass keeps the memory document and AGENTS.md right, every change in the trail with its reason.
export { registerUpkeepJobs, UPKEEP_TICK_QUEUE } from './jobs.ts';
export { createUpkeep, type Upkeep, type UpkeepResult } from './service.ts';
