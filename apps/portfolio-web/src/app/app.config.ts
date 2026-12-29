import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { APP_NAME } from '@core/app-name';
import { APP_VERSION } from '@core/app-version';
import { provideAppConfig } from '@core/config/provide-app-config';
import { credentialsInterceptor } from '@core/http/credentials.interceptor';
import { failureInterceptor } from '@core/http/failure.interceptor';
import { languageInterceptor } from '@core/i18n/language.interceptor';
import { provideI18n } from '@core/i18n/provide-i18n';
import { AppErrorHandler } from '@core/log/app-error-handler';
import { provideSeo } from '@core/seo/provide-seo';
import { DEFAULT_THEME_MODE } from '@core/theme/theme.service';
import { provideAnalytics } from '@features/analytics/public-api';
import { provideAuth, sessionExpiredInterceptor } from '@features/auth/public-api';
import { provideAwayTitle, provideConsoleGreeting } from '@features/site-seo/public-api';
import { uiI18n } from '@shared/i18n/ui.i18n';
import packageJson from '../../package.json';
import { routes } from './app.routes';
import { appI18n } from './i18n/app.i18n';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: APP_NAME, useValue: 'Manuel Braun' },
    // Kept up to date by `nx release`.
    { provide: APP_VERSION, useValue: packageJson.version },
    { provide: ErrorHandler, useClass: AppErrorHandler },
    // Light for a new visitor, also with a dark system. Dark stays selectable. Mirrored by the
    // inline script in index.html.
    { provide: DEFAULT_THEME_MODE, useValue: 'light' },
    provideRouter(
      routes,
      withComponentInputBinding(),
      // A new page starts at the top, going back restores the position, `#fragment` links scroll.
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
    ),
    provideClientHydration(),
    provideHttpClient(
      // A response runs through the list backwards, so `failureInterceptor` comes last: the
      // others then see a `Failure`.
      withInterceptors([
        languageInterceptor,
        credentialsInterceptor,
        sessionExpiredInterceptor,
        failureInterceptor,
      ]),
    ),
    provideAppConfig(),
    provideAuth(),
    // English unless the browser asks for German, or the visitor chose a language.
    provideI18n({ shared: [uiI18n, appI18n], defaultLanguage: 'en' }),
    provideSeo(),
    // A different tab title while the visitor looks elsewhere, as set in the SEO settings.
    provideAwayTitle(),
    // The own page view counter and Plausible, both without cookies. In the browser only.
    provideAnalytics(),
    // Banner, boot lines and commands for developers in the browser console, from the SEO
    // settings.
    provideConsoleGreeting(),
  ],
};
