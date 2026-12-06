import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AnalyticsApi } from '@api/analytics/analytics.api';
import { asyncState } from '@core/state/async-state';
import { AnalyticsRange } from '../model/analytics';

/** The totals of the chosen period for the analytics page. Provided in the feature routes. */
@Service({ autoProvided: false })
export class AnalyticsStore {
  private readonly _analyticsApi = inject(AnalyticsApi);
  private readonly _days = signal<AnalyticsRange>(30);

  private readonly _summary = rxResource({
    params: () => this._days(),
    stream: ({ params }) => this._analyticsApi.getSummary(params),
  });

  readonly days = this._days.asReadonly();
  readonly summaryState = asyncState(this._summary);
  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly summary = computed(() => (this._summary.hasValue() ? this._summary.value() : undefined));

  setDays(days: AnalyticsRange): void {
    this._days.set(days);
  }

  reload(): void {
    this._summary.reload();
  }
}
