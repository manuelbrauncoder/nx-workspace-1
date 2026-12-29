import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import type { PlausibleRequestPayload } from '@plausible-analytics/tracker';
import { filter } from 'rxjs';
import { AppConfigService, type PlausibleConfig } from '../config/app-config';
import { AppLog } from '../log/app-log';
import { countsPageViews } from './count-page-views';

/** The query parameters Plausible reads the source of a visit from. All others stay private. */
const SOURCE_PARAMS = [
  'ref',
  'source',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
];

export interface PlausibleTrackerOptions {
  /** Whether this visitor is left out, e.g. a signed-in admin. Asked for every event. */
  ignored?: () => boolean;
}

type Tracker = typeof import('@plausible-analytics/tracker');

/**
 * Reports the pages with `countPageViews()`, clicks on external links there and own events to
 * Plausible. Does nothing until `providePlausible()` started it, and nothing in a deployment
 * without `plausible` in its runtime config: the library is not even loaded then.
 *
 * @example
 * inject(PlausibleTracker).track('Contact message');
 */
@Service()
export class PlausibleTracker {
  private readonly _router = inject(Router);
  private readonly _document = inject(DOCUMENT);
  private readonly _config = inject(AppConfigService);
  private readonly _log = inject(AppLog);
  private readonly _destroyRef = inject(DestroyRef);

  private _started = false;
  private _ignored: () => boolean = () => false;
  private _tracker: Promise<Tracker | undefined> | undefined;
  private _lastPath: string | undefined;
  /** Whether the page shown counts. Events of all other pages are dropped. */
  private _pageCounts = false;

  /** Call it in the browser only, the library needs `window`. */
  start({ ignored }: PlausibleTrackerOptions = {}): void {
    if (this._started) return;
    this._started = true;
    if (ignored) this._ignored = ignored;
    this._router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((event) => this._onNavigation(event.urlAfterRedirects));
  }

  /** Reports an event by the name of its goal in Plausible. Never put personal data into it. */
  track(name: string): void {
    void this._tracker?.then((tracker) => tracker?.track(name, {}));
  }

  private _onNavigation(url: string): void {
    // The first navigation ends after the app initializers, so the config is loaded by now.
    const config = this._config.plausible;
    if (!config) return;
    this._tracker ??= this._load(config);

    // The URL of the event, not of the address bar: an app may remove `?ref=` from the address.
    const page = new URL(url, this._document.location.origin);
    // a jump to a section (`/#projects`) or a changed query is no new page
    if (page.pathname === this._lastPath) return;
    this._lastPath = page.pathname;

    const counts = countsPageViews(this._router.routerState.snapshot.root);
    void this._tracker.then((tracker) => {
      this._pageCounts = counts;
      // Also for a page that does not count: `_transform` drops the view, and the library stops
      // measuring the time on the page before.
      tracker?.track('pageview', { url: page.href });
    });
  }

  private async _load(config: PlausibleConfig): Promise<Tracker | undefined> {
    try {
      const tracker = await import('@plausible-analytics/tracker');
      tracker.init({
        domain: config.domain,
        endpoint: config.endpoint,
        // would count every page, also the private ones
        autoCapturePageviews: false,
        outboundLinks: true,
        logging: false,
        transformRequest: (payload) => this._transform(payload),
      });
      return tracker;
    } catch (error) {
      // a statistic, nothing the visitor needs to hear about
      this._log.debug('Plausible not loaded', error);
      return undefined;
    }
  }

  /** Drops what must not be counted and shortens the rest to what the statistics need. */
  private _transform(payload: PlausibleRequestPayload): PlausibleRequestPayload | null {
    if (!this._pageCounts || this._ignored()) return null;
    return { ...payload, u: this._pageUrl(payload.u), r: this._referrer(payload.r) };
  }

  /** The URL without fragment and without query parameters other than the source. */
  private _pageUrl(url: string): string {
    const { origin, pathname, searchParams } = new URL(url);
    const source = new URLSearchParams(
      [...searchParams].filter(([name]) => SOURCE_PARAMS.includes(name)),
    ).toString();
    return `${origin}${pathname}${source ? `?${source}` : ''}`;
  }

  /** Only the site a visitor came from, not the page. */
  private _referrer(referrer: string | null | undefined): string | null {
    if (!referrer) return null;
    try {
      const { protocol, host } = new URL(referrer);
      return host ? `${protocol}//${host}` : null;
    } catch {
      return null;
    }
  }
}
