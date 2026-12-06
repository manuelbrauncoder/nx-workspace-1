import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { LegalPageName } from './model/legal';
import { LegalStore } from './state/legal.store';
import { legalPageI18n } from './ui/legal-page/legal-page.i18n';

const loadLegalPage = () => import('./ui/legal-page/legal-page').then((m) => m.LegalPage);

export const legalRoutes: Routes = [
  {
    path: '',
    // The stores live as long as the feature.
    providers: [LegalStore],
    // Reachable through the footer, but of no use in a search result. Applies to every child.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(legalPageI18n)],
    children: [
      {
        path: 'imprint',
        title: 'legalPage.titles.imprint',
        data: { page: 'imprint' satisfies LegalPageName },
        loadComponent: loadLegalPage,
      },
      {
        path: 'privacy',
        title: 'legalPage.titles.privacy',
        data: { page: 'privacy' satisfies LegalPageName },
        loadComponent: loadLegalPage,
      },
      {
        path: 'accessibility',
        title: 'legalPage.titles.accessibility',
        data: { page: 'accessibility' satisfies LegalPageName },
        loadComponent: loadLegalPage,
      },
      {
        path: 'cookies',
        title: 'legalPage.titles.cookies',
        data: { page: 'cookies' satisfies LegalPageName },
        loadComponent: loadLegalPage,
      },
    ],
  },
];
