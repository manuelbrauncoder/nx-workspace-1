import { isPlatformBrowser } from '@angular/common';
import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  PLATFORM_ID,
  provideEnvironmentInitializer,
} from '@angular/core';
import { providePlausible } from '@core/analytics/provide-plausible';
import { AuthStore } from '@features/auth/public-api';
import { DeviceOptOut } from './state/device-opt-out';
import { PageViewTracker } from './state/page-view-tracker';

/**
 * Counts the page views of the pages with `countPageViews()`, in the browser only: with the own
 * counter and, if the runtime config has `plausible`, with Plausible as well. The first
 * navigation ends after the app initializers, so the runtime config with the URL of the backend
 * is loaded by then.
 */
export function provideAnalytics(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideEnvironmentInitializer(() => {
      if (isPlatformBrowser(inject(PLATFORM_ID))) {
        inject(PageViewTracker).start();
      }
    }),
    // Leaves out the same visitors as the own counter, whose backend skips a signed-in admin.
    providePlausible({
      ignored: () => {
        const auth = inject(AuthStore);
        const optOut = inject(DeviceOptOut);
        return () => auth.isAdmin() || optOut.ignored();
      },
    }),
  ]);
}
