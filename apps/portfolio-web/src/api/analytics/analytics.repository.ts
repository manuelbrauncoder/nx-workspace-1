import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { AppConfigService } from '@core/config/app-config';
import { map, Observable } from 'rxjs';
import { AnalyticsRange, AnalyticsSummary } from './analytics-summary';
import { AnalyticsSummaryDtoMapper } from './analytics-summary-dto.mapper';
import { AnalyticsSummaryResponseDto } from './analytics.dto';
import { PageView } from './page-view';
import { PageViewDtoMapper } from './page-view-dto.mapper';

/**
 * Talks to the page view counter of the backend: reporting a view is public, reading the totals
 * is admin only.
 */
@Service()
export class AnalyticsRepository {
  private readonly _http = inject(HttpClient);
  private readonly _config = inject(AppConfigService);
  private readonly _pageViewMapper = inject(PageViewDtoMapper);
  private readonly _summaryMapper = inject(AnalyticsSummaryDtoMapper);

  private get _url(): string {
    return `${this._config.apiBaseUrl}/analytics`;
  }

  /** Counts a page view. Answers without a body, also when the backend did not count it. */
  recordPageView(view: PageView): Observable<void> {
    return this._http
      .post(`${this._url}/page-views`, this._pageViewMapper.toDto(view))
      .pipe(map(() => undefined));
  }

  /** The totals of the last `days` days. Admin only. */
  getSummary(days: AnalyticsRange): Observable<AnalyticsSummary> {
    return this._http
      .get<AnalyticsSummaryResponseDto>(`${this._url}/summary`, { params: { days } })
      .pipe(map((response) => this._summaryMapper.toModel(response.summary)));
  }
}
