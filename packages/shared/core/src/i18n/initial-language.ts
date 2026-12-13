import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, inject, PLATFORM_ID, REQUEST } from '@angular/core';
import {
  APP_LANGUAGE_CODES,
  AppLanguage,
  DEFAULT_APP_LANGUAGE,
  LANGUAGE_COOKIE,
  OFFERED_APP_LANGUAGES,
} from './languages';

const isOffered = (value: unknown, offered: readonly AppLanguage[]): value is AppLanguage =>
  offered.includes(value as AppLanguage);

/** Value of the language cookie in a `Cookie` header or in `document.cookie`. */
export function languageFromCookie(
  cookies: string | null | undefined,
  offered: readonly AppLanguage[] = APP_LANGUAGE_CODES,
): AppLanguage | undefined {
  const value = cookies
    ?.split(';')
    .map((cookie) => cookie.trim().split('='))
    .find(([name]) => name === LANGUAGE_COOKIE)?.[1];
  return isOffered(value, offered) ? value : undefined;
}

/** First offered language of an `Accept-Language` header, which lists them by preference. */
export function languageFromAcceptLanguage(
  header: string | null | undefined,
  offered: readonly AppLanguage[] = APP_LANGUAGE_CODES,
): AppLanguage | undefined {
  return header
    ?.split(',')
    .map((entry) => entry.split(';')[0].trim().split('-')[0].toLowerCase())
    .find((language) => isOffered(language, offered));
}

/**
 * Language the app starts in. The server decides from the cookie, then the browser preference,
 * then the fallback of the app (`DEFAULT_APP_LANGUAGE`), and renders `<html lang>` accordingly.
 * Cookie and browser count only with a language the app offers (`OFFERED_APP_LANGUAGES`). The
 * browser takes over that attribute, so both always agree and hydration never sees a different
 * language.
 */
export function injectInitialLanguage(): AppLanguage {
  const fallbackLanguage = inject(DEFAULT_APP_LANGUAGE);
  const offered = inject(OFFERED_APP_LANGUAGES);
  const request = inject(REQUEST, { optional: true });
  if (request) {
    return (
      languageFromCookie(request.headers.get('cookie'), offered) ??
      languageFromAcceptLanguage(request.headers.get('accept-language'), offered) ??
      fallbackLanguage
    );
  }
  const rendered = inject(DOCUMENT).documentElement.lang;
  const fallback = isOffered(rendered, offered) ? rendered : fallbackLanguage;
  // The server DOM has no cookies. Without a request, e.g. while the build extracts the routes,
  // there is nothing else to go by.
  return isPlatformBrowser(inject(PLATFORM_ID))
    ? (languageFromCookie(inject(DOCUMENT).cookie, offered) ?? fallback)
    : fallback;
}
