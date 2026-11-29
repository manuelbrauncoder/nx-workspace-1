import { Component, computed, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { TranslationKey } from '@core/i18n/translation-key';
import { AsyncContent } from '@shared/async-content/async-content';
import { UiBreadcrumb, UiBreadcrumbItem } from '@shared/ui/breadcrumb/breadcrumb';
import { UiButton } from '@shared/ui/button/button';
import { UiCardImports } from '@shared/ui/card/card';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiStackedBar, UiStackedBarSegment } from '@shared/ui/stacked-bar/stacked-bar';
import { UiText } from '@shared/ui/text/text';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { UiToggleGroup, UiToggleGroupOption } from '@shared/ui/toggle-group/toggle-group';
import { AnalyticsStore } from '../../application/analytics.store';
import { DeviceOptOut } from '../../application/device-opt-out';
import { ANALYTICS_RANGES, AnalyticsRange, ReferrerSource } from '../../domain/analytics';
import { DailyChart } from '../daily-chart/daily-chart';
import { LocalNumberPipe } from '../local-number.pipe';
import { RankingCard, RankingRow } from '../ranking-card/ranking-card';

const RANGE_LABELS = {
  7: 'analyticsOverview.range.7',
  30: 'analyticsOverview.range.30',
  90: 'analyticsOverview.range.90',
  365: 'analyticsOverview.range.365',
} as const satisfies Record<AnalyticsRange, TranslationKey>;

const REFERRER_LABELS = {
  google: 'analyticsOverview.referrers.sources.google',
  bing: 'analyticsOverview.referrers.sources.bing',
  duckduckgo: 'analyticsOverview.referrers.sources.duckduckgo',
  ecosia: 'analyticsOverview.referrers.sources.ecosia',
  yahoo: 'analyticsOverview.referrers.sources.yahoo',
  'ai-assistant': 'analyticsOverview.referrers.sources.ai-assistant',
  linkedin: 'analyticsOverview.referrers.sources.linkedin',
  xing: 'analyticsOverview.referrers.sources.xing',
  github: 'analyticsOverview.referrers.sources.github',
  x: 'analyticsOverview.referrers.sources.x',
  facebook: 'analyticsOverview.referrers.sources.facebook',
  instagram: 'analyticsOverview.referrers.sources.instagram',
  reddit: 'analyticsOverview.referrers.sources.reddit',
  youtube: 'analyticsOverview.referrers.sources.youtube',
  stackoverflow: 'analyticsOverview.referrers.sources.stackoverflow',
  whatsapp: 'analyticsOverview.referrers.sources.whatsapp',
  slack: 'analyticsOverview.referrers.sources.slack',
  teams: 'analyticsOverview.referrers.sources.teams',
  email: 'analyticsOverview.referrers.sources.email',
  other: 'analyticsOverview.referrers.sources.other',
} as const satisfies Record<ReferrerSource, TranslationKey>;

/** The page views of the site on `/admin/analytics`: totals, history, top lists. */
@Component({
  selector: 'app-analytics-overview',
  imports: [
    TranslatePipe,
    AsyncContent,
    UiBreadcrumb,
    UiButton,
    UiCardImports,
    UiIcon,
    UiStackedBar,
    UiText,
    UiToggleGroup,
    DailyChart,
    LocalNumberPipe,
    RankingCard,
  ],
  styleUrl: './analytics-overview.scss',
  templateUrl: './analytics-overview.html',
})
export class AnalyticsOverview {
  private readonly _store = inject(AnalyticsStore);
  private readonly _optOut = inject(DeviceOptOut);
  private readonly _i18n = inject(I18nService);
  private readonly _toast = inject(UiToastService);
  private readonly _breadcrumb: UiBreadcrumbItem[] = [
    { labelKey: 'admin.areas.hub', path: '/admin' },
    { labelKey: 'admin.areas.analytics' },
  ];

  private readonly _ranges = computed<UiToggleGroupOption<AnalyticsRange>[]>(() =>
    ANALYTICS_RANGES.map((days) => ({
      value: days,
      label: this._i18n.translate(RANGE_LABELS[days]),
    })),
  );

  private readonly _pages = computed<RankingRow[]>(() =>
    (this._store.summary()?.pages ?? []).map((row) => ({
      label: row.path,
      count: row.views,
      code: true,
    })),
  );

  private readonly _referrers = computed<RankingRow[]>(() =>
    (this._store.summary()?.referrers ?? []).map((row) => ({
      label: this._i18n.translate(
        row.source ? REFERRER_LABELS[row.source] : 'analyticsOverview.referrers.direct',
      ),
      count: row.visits,
    })),
  );

  private readonly _refs = computed<RankingRow[]>(() =>
    (this._store.summary()?.refs ?? []).map((row) => ({
      label: row.ref,
      count: row.visits,
      code: true,
    })),
  );

  private readonly _countries = computed<RankingRow[]>(() => {
    const names = new Intl.DisplayNames(this._i18n.locale(), { type: 'region' });
    return (this._store.summary()?.countries ?? []).map((row) => ({
      label: row.country
        ? (names.of(row.country) ?? row.country)
        : this._i18n.translate('analyticsOverview.countries.unknown'),
      count: row.visits,
    }));
  });

  // Fixed order and colours, so a part keeps its colour between periods.
  private readonly _devices = computed<UiStackedBarSegment[]>(() => {
    const rows = this._store.summary()?.devices ?? [];
    const visits = (device: string) => rows.find((row) => row.device === device)?.visits ?? 0;
    return [
      this._segment('analyticsOverview.audience.mobile', visits('mobile'), 'var(--chart-1)'),
      this._segment('analyticsOverview.audience.desktop', visits('desktop'), 'var(--chart-3)'),
    ];
  });

  private readonly _languages = computed<UiStackedBarSegment[]>(() => {
    const rows = this._store.summary()?.languages ?? [];
    const visits = (language: string) => rows.find((row) => row.language === language)?.visits ?? 0;
    return [
      this._segment('analyticsOverview.audience.de', visits('de'), 'var(--chart-1)'),
      this._segment('analyticsOverview.audience.en', visits('en'), 'var(--chart-3)'),
    ];
  });

  private _segment(label: TranslationKey, value: number, color: string): UiStackedBarSegment {
    return { label: this._i18n.translate(label), value, color };
  }

  private _setDays(days: AnalyticsRange | null): void {
    // the group keeps one option selected, a click on it again gives null
    if (days !== null) this._store.setDays(days);
  }

  private _toggleDevice(): void {
    const ignored = !this._optOut.ignored();
    this._optOut.set(ignored);
    this._toast.success(
      this._i18n.translate(
        ignored ? 'analyticsOverview.device.ignoredToast' : 'analyticsOverview.device.countedToast',
      ),
    );
  }
}
