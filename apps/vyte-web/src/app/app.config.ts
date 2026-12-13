import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withRouterConfig,
} from '@angular/router';
import { APP_NAME } from '@core/app-name';
import { APP_VERSION } from '@core/app-version';
import { provideAppConfig } from '@core/config/provide-app-config';
import { credentialsInterceptor } from '@core/http/credentials.interceptor';
import { failureInterceptor } from '@core/http/failure.interceptor';
import { languageInterceptor } from '@core/i18n/language.interceptor';
import { provideI18n } from '@core/i18n/provide-i18n';
import { AppErrorHandler } from '@core/log/app-error-handler';
import { provideDeveloperGreeting } from '@core/log/provide-developer-greeting';
import { provideSeo } from '@core/seo/provide-seo';
import { FORCED_THEME_MODE } from '@core/theme/theme.service';
import { provideAuth, sessionExpiredInterceptor } from '@features/auth/public-api';
import { uiI18n } from '@shared/i18n/ui.i18n';
import packageJson from '../../package.json';
import { routes } from './app.routes';
import { appI18n } from './i18n/app.i18n';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: APP_NAME, useValue: 'Vyte' },
    // Kept up to date by `nx release`.
    { provide: APP_VERSION, useValue: packageJson.version },
    // Designed for light only so far, there is no theme toggle.
    { provide: FORCED_THEME_MODE, useValue: 'light' },
    { provide: ErrorHandler, useClass: AppErrorHandler },
    provideRouter(
      routes,
      withComponentInputBinding(),
      // The pages of one event sit below its frame (`events/:id`) and read its `id` as input.
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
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
    // German only for now: the English texts stay, but no visitor gets them and there is no toggle.
    provideI18n({ shared: [uiI18n, appI18n], languages: ['de'] }),
    provideSeo(),
    provideDeveloperGreeting(),
  ],
};
