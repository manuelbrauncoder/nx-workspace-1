import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { formatLocalDate } from '@core/i18n/local-date';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiText } from '@shared/ui/text/text';
import { DailyCount } from '../../domain/analytics';
import { LocalNumberPipe } from '../local-number.pipe';

interface Bucket {
  key: string;
  label: string;
  views: number;
  visits: number;
  /** Height of the bar in percent of the highest one. */
  share: number;
}

/**
 * The page views of a period as bars, one per day or, with `byMonth`, per month. The bars are
 * decoration: the same numbers are in a table below that screen readers and keyboards reach.
 */
@Component({
  selector: 'app-daily-chart',
  imports: [TranslatePipe, UiIcon, UiText, LocalNumberPipe],
  styleUrl: './daily-chart.scss',
  templateUrl: './daily-chart.html',
})
export class DailyChart {
  private readonly _i18n = inject(I18nService);

  readonly daily = input.required<readonly DailyCount[]>();
  readonly byMonth = input(false);

  private readonly _buckets = computed<Bucket[]>(() => {
    const locale = this._i18n.locale();
    const groups = new Map<string, { day: Date; views: number; visits: number }>();
    for (const { day, views, visits } of this.daily()) {
      // the days are midnight UTC, so the date part of the ISO string is the day of the site
      const key = this.byMonth() ? day.toISOString().slice(0, 7) : day.toISOString().slice(0, 10);
      const group = groups.get(key) ?? { day, views: 0, visits: 0 };
      group.views += views;
      group.visits += visits;
      groups.set(key, group);
    }

    const month = new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const max = Math.max(1, ...[...groups.values()].map((group) => group.views));
    return [...groups].map(([key, group]) => ({
      key,
      label: this.byMonth()
        ? month.format(group.day)
        : formatLocalDate(group.day, locale, 'date', 'UTC'),
      views: group.views,
      visits: group.visits,
      share: (group.views / max) * 100,
    }));
  });

  private readonly _peak = computed(() => Math.max(0, ...this._buckets().map((b) => b.views)));
}
