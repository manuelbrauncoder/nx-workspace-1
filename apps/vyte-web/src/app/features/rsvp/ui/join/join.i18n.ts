import { defineI18nScope } from '@core/i18n/i18n-scope';
import type de from './i18n/de.json';

declare module '@core/i18n/translation-key' {
  interface I18nScopes {
    join: typeof de;
  }
}

/** Texts only the page of a group link has. The ones of the invitation come from `rsvpI18n`. */
export const joinI18n = defineI18nScope('join', {
  de: () => import('./i18n/de.json'),
  en: () => import('./i18n/en.json'),
});
