// @ts-check
import { defineConfig } from 'eslint/config';
import angularConfig from '../../eslint.angular.mjs';
import baseConfig from '../../eslint.config.mjs';

/**
 * Architecture boundaries inside the app: ui -> state -> model -> api. The
 * boundaries between the app and the shared libs, and the ban on the UI libraries outside of
 * `ui`, are set through Nx tags in the root `eslint.config.mjs`.
 * A later block replaces the rule of an earlier one, so each block lists every restriction
 * that applies to its files.
 */
// Who is signed in concerns every page, so the auth feature opens exactly one file to the app
// shell and to other features. Everything else of it stays private.
const AUTH_PUBLIC_API = '@features/auth/public-api';
// The image field picks from and uploads to the library, which the editors of several features
// share. The media feature opens exactly one file to other features.
const MEDIA_PUBLIC_API = '@features/media/public-api';
// The message bell in the header belongs to the admin feature. Only the app shell may import it.
const ADMIN_PUBLIC_API = '@features/admin/public-api';
const CROSS_FEATURE = {
  regex: `^@features/(?!(auth|media)/public-api$)`,
  message: `Features must not import each other, except for ${AUTH_PUBLIC_API} and ${MEDIA_PUBLIC_API}. Inside a feature use relative imports.`,
};
const LAYOUT = {
  regex: `^@(features/(?!(auth|admin)/public-api$)|api/)`,
  message: `The app shell must not depend on features or the API layer, except for ${AUTH_PUBLIC_API} and ${ADMIN_PUBLIC_API}.`,
};
const API_LAYER = {
  regex: '^@api/',
  message: 'Only state and model of a feature may import from the API layer.',
};
// The wire format of the API is known to the API layer only, the rest of the app uses models.
const CONTRACTS = {
  regex: '^@(portfolio/)?contracts/',
  message:
    'Only the API layer may import from @contracts and @portfolio/contracts. Use the models of the feature instead.',
};
// The translation library stays behind `core/i18n`, so swapping it stays local as well.
const I18N_LIBRARY = {
  regex: '^@jsverse/',
  message: 'Use I18nService and the pipes from @core/i18n instead.',
};
/**
 * @param {string[]} files
 * @param {{ regex: string, message: string }[]} patterns
 * @returns {import('eslint').Linter.Config}
 */
const restrictImports = (files, patterns) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

export default defineConfig([
  ...baseConfig,
  ...angularConfig,
  restrictImports(['src/app/*.ts'], [CONTRACTS, I18N_LIBRARY]),
  // The app shell frames every page, so it knows neither features nor the API layer. The
  // exceptions are the public APIs of the auth feature (account) and the admin feature (bell).
  restrictImports(['src/app/layout/**/*.ts'], [LAYOUT, CONTRACTS, I18N_LIBRARY]),
  restrictImports(
    ['src/api/**/*.ts'],
    [
      {
        regex: '^@features/',
        message: 'The API layer stands on its own and must not depend on features.',
      },
    ],
  ),
  restrictImports(
    ['src/app/features/**/*.ts'],
    [CROSS_FEATURE, API_LAYER, CONTRACTS, I18N_LIBRARY],
  ),
  restrictImports(
    ['src/app/features/*/ui/**/*.ts'],
    [CROSS_FEATURE, API_LAYER, CONTRACTS, I18N_LIBRARY],
  ),
  // A component spec renders the real store and mocks the API class behind it.
  restrictImports(['src/app/features/*/ui/**/*.spec.ts'], [CROSS_FEATURE, CONTRACTS, I18N_LIBRARY]),
  // Stores call the API classes of the API layer directly.
  restrictImports(
    ['src/app/features/*/state/**/*.ts'],
    [
      CROSS_FEATURE,
      CONTRACTS,
      I18N_LIBRARY,
      { regex: '(^|/)ui/', message: 'state must not depend on ui.' },
    ],
  ),
  // `model` holds the types of the feature and pure functions on them, so it uses the API layer for
  // types and constants only.
  restrictImports(
    ['src/app/features/*/model/**/*.ts'],
    [
      CROSS_FEATURE,
      CONTRACTS,
      I18N_LIBRARY,
      {
        regex: '(^|/)(state|ui)/',
        message: 'model must not depend on state or ui.',
      },
      {
        regex: '^@api/.*\\.api$',
        message: 'model holds types and pure functions. Stores call the API classes.',
      },
      { regex: '^@angular/common/http', message: 'model must stay free of HTTP concerns.' },
    ],
  ),
]);
