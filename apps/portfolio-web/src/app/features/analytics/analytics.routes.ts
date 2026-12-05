import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { AnalyticsStore } from './state/analytics.store';
import { analyticsOverviewI18n } from './ui/analytics-overview/analytics-overview.i18n';

// `adminGuard` sits on the parent route in `app.routes.ts`. The tracker reports
// page views on every page and talks to `AnalyticsRepository` directly.
export const analyticsRoutes: Routes = [
  {
    path: '',
    providers: [AnalyticsStore],
    title: 'analyticsOverview.title',
    // Admin pages do not belong into a search result.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(analyticsOverviewI18n)],
    loadComponent: () =>
      import('./ui/analytics-overview/analytics-overview').then((m) => m.AnalyticsOverview),
  },
];
