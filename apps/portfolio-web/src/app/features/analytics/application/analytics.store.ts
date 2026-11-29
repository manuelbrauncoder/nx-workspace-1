import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { asyncState } from '@core/state/async-state';
import { AnalyticsRange } from '../domain/analytics';
import { AnalyticsUseCase } from '../domain/analytics.usecase';

/** The totals of the chosen period for the analytics page. Provided in the feature routes. */
@Service({ autoProvided: false })
export class AnalyticsStore {
  private readonly _useCase = inject(AnalyticsUseCase);
  private readonly _days = signal<AnalyticsRange>(30);

  private readonly _summary = rxResource({
    params: () => this._days(),
    stream: ({ params }) => this._useCase.getSummary(params),
  });

  readonly days = this._days.asReadonly();
  readonly summaryState = asyncState(this._summary);
  // Reading `value()` of a failed resource throws, hence the `hasValue()` guard.
  readonly summary = computed(() => (this._summary.hasValue() ? this._summary.value() : undefined));

  setDays(days: AnalyticsRange): void {
    this._days.set(days);
  }

  reload(): void {
    this._summary.reload();
  }
}
