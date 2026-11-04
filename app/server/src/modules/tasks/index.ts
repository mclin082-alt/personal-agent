// Public entry point of the tasks module (F05, F06): proposals, confirmation, task list.
export { registerTaskRoutes, sendTaskResult, type TaskRouteDeps } from './routes.ts';
export { createTasks, type NewProposal, type TaskResult, type Tasks } from './service.ts';
