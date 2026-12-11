import { effect, inject, Injector, Service } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppLog } from '@core/log/app-log';
import { SeoService } from '@core/seo/seo.service';
import { SiteSeoStore } from './site-seo.store';

/**
 * Hands the away title of the SEO settings to `SeoService`, on every page. Loads the settings once
 * per visit and follows `SiteSeoStore`, so a save in the SEO editor shows at once in that tab;
 * other open tabs keep their text until the next page load. Started once by
 * `provideAwayTitle()`, in the browser only, as only the browser hides tabs.
 */
@Service()
export class AwayTitle {
  private readonly _store = inject(SiteSeoStore);
  private readonly _seoService = inject(SeoService);
  private readonly _i18n = inject(I18nService);
  private readonly _log = inject(AppLog);
  private readonly _injector = inject(Injector);

  private _started = false;

  start(): void {
    if (this._started) return;
    this._started = true;

    this._store.load();
    // Follows the language, so the text switches with it.
    effect(
      () => {
        const state = this._store.seoState();
        if (state.loadingState === 'failure') {
          // A nicety, nothing the visitor needs to hear about.
          this._log.debug('Away title not loaded', state.failure);
          return;
        }
        const settings = this._store.seo();
        const awayTitle = settings?.awayTitle;
        this._seoService.setAwayTitle(
          awayTitle && {
            title: this._i18n.localize(awayTitle),
            delayMs: settings.awayTitleDelaySeconds * 1000,
          },
        );
      },
      { injector: this._injector },
    );
  }
}
