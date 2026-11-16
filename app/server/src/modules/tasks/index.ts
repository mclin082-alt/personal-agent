// Public entry point of the tasks module (F05, F06): proposals, confirmation, task list.
export { registerTaskRoutes, sendTaskResult, type TaskRouteDeps } from './routes.ts';
export {
  createTasks,
  goalTaskKey,
  type ItemSource,
  type NewItem,
  type SaveNewResult,
  snapOf,
  type TaskResult,
  type Tasks,
} from './service.ts';
