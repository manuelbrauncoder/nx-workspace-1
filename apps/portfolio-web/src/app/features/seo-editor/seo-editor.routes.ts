import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { SeoEditorStore } from './state/seo-editor.store';
import { seoEditorI18n } from './ui/seo-editor/seo-editor.i18n';

export const seoEditorRoutes: Routes = [
  {
    path: '',
    title: 'seoEditor.title',
    // The store lives as long as the feature.
    providers: [SeoEditorStore],
    // Admin pages do not belong into a search result.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(seoEditorI18n)],
    loadComponent: () => import('./ui/seo-editor/seo-editor').then((m) => m.SeoEditor),
  },
];
