import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { GuestsStore } from './state/guests.store';
import { guestGroupsI18n } from './ui/guest-groups/guest-groups.i18n';
import { guestListI18n } from './ui/guest-list/guest-list.i18n';

// Mounted at `guests` below the frame of an event (`events/:id`, with `authGuard`) in
// `app.routes.ts`. The routes below inherit its `id` (`paramsInheritanceStrategy: 'always'`).
export const guestsRoutes: Routes = [
  {
    path: '',
    // The store lives as long as the feature.
    providers: [GuestsStore],
    // Guest lists are private.
    data: routeSeo({ index: false }),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'guestList.title',
        // The title of the loaded event replaces this one, see `GuestList`.
        canActivate: [loadI18nScope(guestListI18n)],
        loadComponent: () => import('./ui/guest-list/guest-list').then((m) => m.GuestList),
      },
      {
        path: 'groups',
        title: 'guestGroups.title',
        // Its QR dialog and a few words belong to the guest list.
        canActivate: [loadI18nScope(guestListI18n), loadI18nScope(guestGroupsI18n)],
        loadComponent: () => import('./ui/guest-groups/guest-groups').then((m) => m.GuestGroups),
      },
    ],
  },
];
