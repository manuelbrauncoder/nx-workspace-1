import {
  EnvironmentProviders,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { provideTransloco, provideTranslocoMissingHandler } from '@jsverse/transloco';
import { I18nMissingHandler } from './i18n-missing-handler';
import type { I18nSharedSource } from './i18n-scope';
import { I18N_SHARED_SOURCES } from './i18n-shared-sources';
import { I18nService } from './i18n.service';
import {
  APP_LANGUAGE_CODES,
  AppLanguage,
  DEFAULT_APP_LANGUAGE,
  DEFAULT_LANGUAGE,
  OFFERED_APP_LANGUAGES,
} from './languages';

export interface I18nOptions {
  /** Shared texts, usually those of the UI library and those of the app. */
  shared: readonly I18nSharedSource[];
  /**
   * Language for a visitor whose browser asks for none of the app's languages and who has not
   * chosen one. `DEFAULT_LANGUAGE` (German) if left out.
   */
  defaultLanguage?: AppLanguage;
  /**
   * Languages a visitor can get from the cookie or the browser, all of `APP_LANGUAGES` if left
   * out. With one language every visitor gets it. Must contain `defaultLanguage`.
   */
  languages?: readonly AppLanguage[];
}

/** Transloco setup shared by the app and the tests. The files are loaded by `I18nService`. */
export function provideI18nLibrary(defaultLanguage = DEFAULT_LANGUAGE): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: APP_LANGUAGE_CODES,
        defaultLang: defaultLanguage,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
    }),
    provideTranslocoMissingHandler(I18nMissingHandler),
  ]);
}

/**
 * Sets up translations and loads the shared texts before the app starts.
 *
 * @example
 * provideI18n({ shared: [uiI18n, appI18n], defaultLanguage: 'en' })
 * provideI18n({ shared: [uiI18n, appI18n], languages: ['de'] })
 */
export function provideI18n(options: I18nOptions): EnvironmentProviders {
  const defaultLanguage = options.defaultLanguage ?? DEFAULT_LANGUAGE;
  if (options.languages && !options.languages.includes(defaultLanguage)) {
    throw new Error(`The offered languages must contain the default language "${defaultLanguage}"`);
  }
  return makeEnvironmentProviders([
    provideI18nLibrary(defaultLanguage),
    { provide: DEFAULT_APP_LANGUAGE, useValue: defaultLanguage },
    ...(options.languages ? [{ provide: OFFERED_APP_LANGUAGES, useValue: options.languages }] : []),
    { provide: I18N_SHARED_SOURCES, useValue: options.shared },
    provideAppInitializer(() => inject(I18nService).init()),
  ]);
}
