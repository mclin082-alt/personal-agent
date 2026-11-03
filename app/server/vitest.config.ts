import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Locally, DATABASE_URL is read from the repo-root .env; CI provides the environment variable directly.
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch {
  // With no .env file, fall back to the existing environment variables.
}

export default defineConfig({
  test: {
    // Integration tests share one database, so run them serially to avoid interference.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
