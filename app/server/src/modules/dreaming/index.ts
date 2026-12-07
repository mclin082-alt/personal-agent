// Public entry point of the dreaming module (ADR 0048): every night, one pass over the day's
// conversation writes a reflection and the synthesis of who the person is and how to act for them.
export { DREAMING_TICK_QUEUE, registerDreamingJobs } from './jobs.ts';
export { createDreaming, type Dreaming, type DreamingResult } from './service.ts';
