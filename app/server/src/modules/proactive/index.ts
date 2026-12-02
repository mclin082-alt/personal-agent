// Public entry point of the proactive module (ADR 0041): looks when the student has said nothing,
// judged before anything is sent, one decision row per look.
export { handleProactiveLookJob, PROACTIVE_TICK_QUEUE, registerProactiveJobs } from './jobs.ts';
export { registerProactiveRoutes } from './routes.ts';
export { createProactive, PROACTIVE_LOOK_QUEUE, type Proactive } from './service.ts';
