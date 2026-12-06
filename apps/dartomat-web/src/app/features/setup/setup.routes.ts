import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { RecentPlayers } from './state/recent-players';
import { SetupStore } from './state/setup.store';
import { setupPageI18n } from './ui/setup-page/setup-page.i18n';

export const setupRoutes: Routes = [
  {
    path: '',
    // Both live as long as the feature.
    providers: [SetupStore, RecentPlayers],
    title: 'setupPage.title',
    data: routeSeo({ description: 'setupPage.description' }),
    canActivate: [loadI18nScope(setupPageI18n)],
    loadComponent: () => import('./ui/setup-page/setup-page').then((m) => m.SetupPage),
  },
];
