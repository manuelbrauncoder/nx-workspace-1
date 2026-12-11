import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { mediaLibraryI18n } from './ui/media-library/media-library.i18n';

// `MediaStore` is app-wide, the image field of other features uses it too.
export const mediaRoutes: Routes = [
  {
    path: '',
    title: 'mediaLibrary.title',
    // Admin pages do not belong into a search result.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(mediaLibraryI18n)],
    loadComponent: () => import('./ui/media-library/media-library').then((m) => m.MediaLibrary),
  },
];
