import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { PhotosStore } from './state/photos.store';
import { photoListI18n } from './ui/photo-list/photo-list.i18n';

// Mounted at `photos` below the frame of an event (`events/:id`, with `authGuard`) in
// `app.routes.ts`. The routes below inherit its `id` (`paramsInheritanceStrategy: 'always'`).
export const photosRoutes: Routes = [
  {
    path: '',
    // The store lives as long as the feature.
    providers: [PhotosStore],
    // Photos of guests are private.
    data: routeSeo({ index: false }),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'photoList.title',
        // The title of the loaded event replaces this one, see `PhotoList`.
        canActivate: [loadI18nScope(photoListI18n)],
        loadComponent: () => import('./ui/photo-list/photo-list').then((m) => m.PhotoList),
      },
    ],
  },
];
