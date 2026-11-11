// Public entry point of the artifacts module (Libraries tab): documents the assistant wrote for
// the student, readable in the app and downloadable as Word, PDF or Markdown.
export { registerArtifactRoutes } from './routes.ts';
export { type Artifacts, createArtifacts } from './service.ts';
