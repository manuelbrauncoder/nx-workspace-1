import { isPlatformBrowser } from '@angular/common';
import { EnvironmentProviders, inject, PLATFORM_ID, provideAppInitializer } from '@angular/core';
import { AppConfigService } from '@core/config/app-config';
import { AwayTitle } from './state/away-title';

/**
 * Shows the away title of the SEO settings while the tab is hidden, on every page. Browser only.
 * Starts once the runtime config with the URL of the backend is loaded: an environment
 * initializer would run before it, and the first change detection would send the request
 * without a URL. Does not wait for the settings themselves, the page renders without them.
 */
export function provideAwayTitle(): EnvironmentProviders {
  return provideAppInitializer(async () => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return;
    }
    const awayTitle = inject(AwayTitle);
    await inject(AppConfigService).load();
    awayTitle.start();
  });
}
