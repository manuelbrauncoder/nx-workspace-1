import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { LegalEditorStore } from './state/legal-editor.store';
import { legalPageMatch } from './state/legal-page.guard';
import { legalOverviewI18n } from './ui/legal-overview/legal-overview.i18n';
import { legalPageEditorI18n } from './ui/legal-page-editor/legal-page-editor.i18n';

export const legalEditorRoutes: Routes = [
  {
    path: '',
    // The store lives as long as the feature.
    providers: [LegalEditorStore],
    // Admin pages do not belong into a search result. Applies to every child.
    data: routeSeo({ index: false }),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'legalOverview.title',
        canActivate: [loadI18nScope(legalOverviewI18n)],
        loadComponent: () =>
          import('./ui/legal-overview/legal-overview').then((m) => m.LegalOverview),
      },
      {
        // The name of the page replaces this title, see `LegalPageEditor`.
        path: ':page',
        title: 'legalPageEditor.title',
        canMatch: [legalPageMatch],
        canActivate: [loadI18nScope(legalPageEditorI18n)],
        loadComponent: () =>
          import('./ui/legal-page-editor/legal-page-editor').then((m) => m.LegalPageEditor),
      },
    ],
  },
];
