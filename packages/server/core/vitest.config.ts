import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  resolve: { tsconfigPaths: true },
  test: {
    name: 'server-core',
    include: ['src/**/*.test.ts'],
    // config.ts reads these on import; logger and error handler import it. No test of this lib
    // connects to the database.
    env: {
      NODE_ENV: 'test',
      CONFIG_PATH: 'src/testing/test-config.json',
      DATABASE_URL: 'postgresql://app:app@localhost:5432/unused',
      SESSION_SECRET: 'test-session-secret-at-least-32-characters',
    },
  },
});
