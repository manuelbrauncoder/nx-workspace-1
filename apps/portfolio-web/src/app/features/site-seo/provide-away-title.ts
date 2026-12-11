import { isPlatformBrowser } from '@angular/common';
import {
  EnvironmentProviders,
  inject,
  PLATFORM_ID,
  provideEnvironmentInitializer,
} from '@angular/core';
import { AwayTitle } from './state/away-title';

/**
 * Shows the away title of the SEO settings while the tab is hidden, on every page. Browser only.
 * The request waits for the app initializers, so the runtime config with the URL of the backend
 * is loaded by then.
 */
export function provideAwayTitle(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      inject(AwayTitle).start();
    }
  });
}
