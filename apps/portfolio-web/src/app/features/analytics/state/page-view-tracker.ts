import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, UrlTree } from '@angular/router';
import { AnalyticsRepository } from '@api/analytics/analytics.repository';
import { I18nService } from '@core/i18n/i18n.service';
import { AppLog } from '@core/log/app-log';
import { filter } from 'rxjs';
import {
  PAGE_VIEW_HOST_PATTERN,
  PAGE_VIEW_PATHS,
  PAGE_VIEW_REF_PATTERN,
  type PageViewPath,
} from '../model/analytics';
import { countsPageViews } from './count-page-views';
import { DeviceOptOut } from './device-opt-out';

/** Where a link came from. `ref` wins, `utm_source` is understood because many links carry it. */
const SOURCE_PARAMS = ['ref', 'utm_source'] as const;
/** Removed from the address together with the source, so a copied link does not carry them on. */
const CAMPAIGN_PARAMS = [...SOURCE_PARAMS, 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

/**
 * Reports each page change on a page with `countPageViews()` to the counter of the backend. Runs
 * in the browser only, so bots that do not run JavaScript are never counted. Stores nothing on
 * the device: the first counted page since loading is the entry of a visit and brings the
 * referrer and the source of the link (`?ref=`). Started once by `provideAnalytics()`.
 */
@Service()
export class PageViewTracker {
  private readonly _router = inject(Router);
  private readonly _document = inject(DOCUMENT);
  private readonly _analyticsRepository = inject(AnalyticsRepository);
  private readonly _i18n = inject(I18nService);
  private readonly _optOut = inject(DeviceOptOut);
  private readonly _log = inject(AppLog);
  private readonly _destroyRef = inject(DestroyRef);

  private _started = false;
  private _entryCounted = false;
  private _lastPath: string | undefined;

  start(): void {
    if (this._started) return;
    this._started = true;
    this._router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((event) => this._onNavigation(event.urlAfterRedirects));
  }

  private _onNavigation(url: string): void {
    if (!countsPageViews(this._router.routerState.snapshot.root)) return;
    const tree = this._router.parseUrl(url);
    const path = this._pathOf(tree);
    // a jump to a section (`/#projects`) or removing the source is no new page
    if (path === this._lastPath) return;
    this._lastPath = path;
    if (!this._isCounted(path)) {
      this._log.warn(`Page ${path} has countPageViews() but is missing in PAGE_VIEW_PATHS`);
      return;
    }

    const entry = !this._entryCounted;
    this._entryCounted = true;
    const ref = entry ? this._takeSource(tree) : undefined;
    if (this._optOut.ignored()) return;

    this._analyticsRepository
      .recordPageView({
        path,
        entry,
        referrer: entry ? this._referrer() : undefined,
        ref,
        language: this._i18n.language(),
      })
      .subscribe({
        // a statistic, nothing the visitor needs to hear about
        error: (failure: unknown) => this._log.debug('Page view not counted', failure),
      });
  }

  private _isCounted(path: string): path is PageViewPath {
    return (PAGE_VIEW_PATHS as readonly string[]).includes(path);
  }

  private _pathOf(tree: UrlTree): string {
    const segments = tree.root.children['primary']?.segments ?? [];
    return `/${segments.map((segment) => segment.path).join('/')}`.toLowerCase();
  }

  /** Host of the page the visitor came from, without `www.`. Nothing for the site itself. */
  private _referrer(): string | undefined {
    const referrer = this._document.referrer;
    if (!referrer) return undefined;
    try {
      const host = new URL(referrer).hostname.toLowerCase();
      if (!host || host === this._document.location.hostname.toLowerCase()) return undefined;
      const short = host.replace(/^www\./, '');
      return PAGE_VIEW_HOST_PATTERN.test(short) ? short : undefined;
    } catch {
      return undefined;
    }
  }

  /** Reads the source of the link and removes the campaign parameters from the address. */
  private _takeSource(tree: UrlTree): string | undefined {
    const params = tree.queryParams;
    const raw = SOURCE_PARAMS.map((name) => params[name]).find(
      (value): value is string => typeof value === 'string' && value !== '',
    );

    if (CAMPAIGN_PARAMS.some((name) => name in params)) {
      const cleaned = this._router.parseUrl(this._router.url);
      cleaned.queryParams = Object.fromEntries(
        Object.entries(cleaned.queryParams).filter(([name]) => !CAMPAIGN_PARAMS.includes(name)),
      );
      void this._router.navigateByUrl(cleaned, { replaceUrl: true });
    }

    const ref = raw?.trim().toLowerCase();
    return ref && PAGE_VIEW_REF_PATTERN.test(ref) ? ref : undefined;
  }
}
