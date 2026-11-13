// Public entry point of the reminders module (ADR 0035): Web Push reminders before tasks.
export { registerReminderJobs } from './jobs.ts';
export { registerReminderRoutes } from './routes.ts';
export { createReminders, defaultAlertMinutes, type Reminders, TEST_NOTIFICATION } from './service.ts';
export { createRemindersSystemRepo, type RemindersSystemRepo } from './system-repo.ts';
