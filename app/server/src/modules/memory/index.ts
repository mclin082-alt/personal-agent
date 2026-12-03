// Public entry point of the memory module (LK01-E03): memory files by topic, written from evidence,
// visible and deletable by the user, loaded as context for the tools that need them.
export { registerMemoryRoutes } from './routes.ts';
export { createMemory, type Memory, type MemorySource } from './service.ts';
