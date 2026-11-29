import { inject, Service } from '@angular/core';
import { AnalyticsRepository } from '@api/analytics/analytics.repository';
import { Observable } from 'rxjs';
import { AnalyticsRange, AnalyticsSummary, PageView } from './analytics';

/**
 * The page view counter. Provided app-wide, because `PageViewTracker` reports the views of every
 * page, not only of this feature.
 */
@Service()
export class AnalyticsUseCase {
  private readonly _analytics = inject(AnalyticsRepository);

  recordPageView(view: PageView): Observable<void> {
    return this._analytics.recordPageView(view);
  }

  getSummary(days: AnalyticsRange): Observable<AnalyticsSummary> {
    return this._analytics.getSummary(days);
  }
}
