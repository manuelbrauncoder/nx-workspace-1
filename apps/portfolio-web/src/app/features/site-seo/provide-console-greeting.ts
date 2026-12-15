import { isPlatformBrowser } from '@angular/common';
import { APP_BOOTSTRAP_LISTENER, inject, Injector, PLATFORM_ID, Provider } from '@angular/core';
import { AppLog } from '@core/log/app-log';
import { DeveloperConsole } from '@core/log/developer-console';

/**
 * Greets developers in the browser console as set in the SEO settings, in place of the plain
 * `provideDeveloperGreeting()`. Starts once the app is bootstrapped, so the runtime config with
 * the URL of the backend is loaded and the boot lines can end there. The greeting itself loads
 * afterwards, it stays out of the first bundle. Skipped during server rendering.
 */
export function provideConsoleGreeting(): Provider {
  return {
    provide: APP_BOOTSTRAP_LISTENER,
    multi: true,
    useFactory: () => {
      const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
      const devConsole = inject(DeveloperConsole);
      const log = inject(AppLog);
      const injector = inject(Injector);
      return () => {
        if (!isBrowser) return;
        const bootstrappedAt = devConsole.now();
        import('./state/console-greeting').then(
          ({ ConsoleGreeting }) => injector.get(ConsoleGreeting).start(bootstrappedAt),
          // A nicety, nothing the visitor needs to hear about.
          (error: unknown) => log.debug('Console greeting not loaded', error),
        );
      };
    },
  };
}
