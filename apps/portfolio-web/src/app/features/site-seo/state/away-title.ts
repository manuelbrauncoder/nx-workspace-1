import { effect, inject, Injector, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { SeoApi } from '@api/seo/seo.api';
import { I18nService } from '@core/i18n/i18n.service';
import { AppLog } from '@core/log/app-log';
import { SeoService } from '@core/seo/seo.service';

/**
 * Hands the away title of the SEO settings to `SeoService`, on every page. Loads the settings once
 * per visit; a change in the admin shows on the next page load. Started once by
 * `provideAwayTitle()`, in the browser only, as only the browser hides tabs.
 */
@Service()
export class AwayTitle {
  private readonly _seoApi = inject(SeoApi);
  private readonly _seoService = inject(SeoService);
  private readonly _i18n = inject(I18nService);
  private readonly _log = inject(AppLog);
  private readonly _injector = inject(Injector);

  private _started = false;

  start(): void {
    if (this._started) return;
    this._started = true;

    const seo = rxResource({ stream: () => this._seoApi.get(), injector: this._injector });
    // Follows the language, so the text switches with it.
    effect(
      () => {
        if (seo.error()) {
          // A nicety, nothing the visitor needs to hear about.
          this._log.debug('Away title not loaded', seo.error());
          return;
        }
        const settings = seo.hasValue() ? seo.value() : undefined;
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
