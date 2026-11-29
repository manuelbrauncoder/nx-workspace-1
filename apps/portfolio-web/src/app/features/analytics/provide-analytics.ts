import { isPlatformBrowser } from '@angular/common';
import {
  EnvironmentProviders,
  inject,
  PLATFORM_ID,
  provideEnvironmentInitializer,
} from '@angular/core';
import { PageViewTracker } from './application/page-view-tracker';

/**
 * Counts the page views of the pages with `countPageViews()`, in the browser only. The first
 * navigation ends after the app initializers, so the runtime config with the URL of the backend
 * is loaded by then.
 */
export function provideAnalytics(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      inject(PageViewTracker).start();
    }
  });
}
