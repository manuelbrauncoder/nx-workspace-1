/// <reference types='vitest' />
import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/portfolio-web',
  plugins: [angular()],
  resolve: { tsconfigPaths: true },
  test: {
    name: 'portfolio-web',
    watch: false,
    // axe walks the whole DOM, which can pass the 5s default on a loaded CI runner
    testTimeout: 15_000,
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['src/test-setup.ts'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/portfolio-web',
      provider: 'v8' as const,
    },
  },
}));
