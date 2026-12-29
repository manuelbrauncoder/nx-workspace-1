import { isPlatformBrowser } from '@angular/common';
import {
  EnvironmentProviders,
  inject,
  PLATFORM_ID,
  provideEnvironmentInitializer,
} from '@angular/core';
import { PlausibleTracker } from './plausible-tracker';

export interface PlausibleOptions {
  /**
   * Runs once in the injection context and returns the check whether the visitor is left out,
   * which is asked for every event.
   */
  ignored?: () => () => boolean;
}

/**
 * Reports page views and events to Plausible, in the browser only and only when the runtime config
 * has `plausible`. Public pages opt in with `countPageViews()` in their route data.
 *
 * @example
 * providePlausible({
 *   ignored: () => {
 *     const auth = inject(AuthStore);
 *     return () => auth.isAdmin();
 *   },
 * })
 */
export function providePlausible({ ignored }: PlausibleOptions = {}): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      inject(PlausibleTracker).start({ ignored: ignored?.() });
    }
  });
}
