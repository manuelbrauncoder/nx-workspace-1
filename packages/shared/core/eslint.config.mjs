// @ts-check
import { defineConfig } from 'eslint/config';
import angularConfig from '../../../eslint.angular.mjs';
import baseConfig from '../../../eslint.config.mjs';

export default defineConfig([
  ...baseConfig,
  ...angularConfig,
  {
    // The one place that may write to the console. Everything else uses AppLog or ServerLog.
    files: ['src/log/log.ts', 'src/log/*.spec.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    // The translation library stays behind `i18n/`, so swapping it stays local.
    files: ['src/**/*.ts'],
    ignores: ['src/i18n/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@jsverse/',
              message: 'Use I18nService and the pipes from @core/i18n instead.',
            },
          ],
        },
      ],
    },
  },
  {
    // The Plausible library stays behind `analytics/`. `no-restricted-syntax`, because a second
    // `no-restricted-imports` would replace the one above.
    files: ['src/**/*.ts'],
    ignores: ['src/analytics/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(ImportDeclaration, ImportExpression)[source.value=/^@plausible-analytics\\//]',
          message: 'Use PlausibleTracker from core/analytics instead.',
        },
      ],
    },
  },
]);
