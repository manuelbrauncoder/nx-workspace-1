import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  resolve: { tsconfigPaths: true },
  test: {
    name: 'server-core',
    include: ['src/**/*.test.ts'],
    // config.ts reads these on import; logger and error handler import it. No test of this lib
    // connects to the database. The cache tests use Redis database 15, the apps use lower numbers,
    // so tests of several projects at once never share keys.
    env: {
      NODE_ENV: 'test',
      CONFIG_PATH: 'src/testing/test-config.json',
      DATABASE_URL: 'postgresql://app:app@localhost:5432/unused',
      SESSION_SECRET: 'test-session-secret-at-least-32-characters',
      REDIS_URL: 'redis://localhost:6379/15',
    },
  },
});
