import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { PortfolioEditorStore } from './state/portfolio-editor.store';
import { portfolioSectionMatch } from './state/portfolio-section.guard';
import { mediaLibraryI18n } from './ui/media-library/media-library.i18n';
import { sectionEditorI18n } from './ui/section-editor/section-editor.i18n';
import { sectionOverviewI18n } from './ui/section-overview/section-overview.i18n';

export const portfolioEditorRoutes: Routes = [
  {
    path: '',
    // The store lives as long as the feature.
    providers: [PortfolioEditorStore],
    // Admin pages do not belong into a search result. Applies to every child.
    data: routeSeo({ index: false }),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'sectionOverview.title',
        canActivate: [loadI18nScope(sectionOverviewI18n)],
        loadComponent: () =>
          import('./ui/section-overview/section-overview').then((m) => m.SectionOverview),
      },
      {
        // Before `:section`, which would not match it anyway.
        path: 'media',
        title: 'mediaLibrary.title',
        canActivate: [loadI18nScope(mediaLibraryI18n)],
        loadComponent: () => import('./ui/media-library/media-library').then((m) => m.MediaLibrary),
      },
      {
        // The name of the section replaces this title, see `SectionEditor`.
        path: ':section',
        title: 'sectionEditor.title',
        canMatch: [portfolioSectionMatch],
        canActivate: [loadI18nScope(sectionEditorI18n)],
        loadComponent: () =>
          import('./ui/section-editor/section-editor').then((m) => m.SectionEditor),
      },
    ],
  },
];
