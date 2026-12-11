import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { seoEditorI18n } from './ui/seo-editor/seo-editor.i18n';

/** The SEO editor. Its store is app-wide, the away title of every page reads it too. */
export const siteSeoRoutes: Routes = [
  {
    path: '',
    title: 'seoEditor.title',
    // Admin pages do not belong into a search result.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(seoEditorI18n)],
    loadComponent: () => import('./ui/seo-editor/seo-editor').then((m) => m.SeoEditor),
  },
];
