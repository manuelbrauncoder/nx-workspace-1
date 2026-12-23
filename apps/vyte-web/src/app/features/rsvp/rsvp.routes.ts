import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { GroupInvitationStore } from './state/group-invitation.store';
import { RsvpStore } from './state/rsvp.store';
import { joinI18n } from './ui/join/join.i18n';
import { rsvpI18n } from './ui/rsvp/rsvp.i18n';

// Mounted at `rsvp/:token` inside `GuestShell` in `app.routes.ts`. The empty path inherits the
// `token` of that route.
export const rsvpRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    providers: [RsvpStore],
    title: 'rsvp.title',
    // Personal pages never belong into a search result. The title of the event replaces this
    // one, see `Rsvp`.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(rsvpI18n)],
    loadComponent: () => import('./ui/rsvp/rsvp').then((m) => m.Rsvp),
  },
];

// Mounted at `join/:token` the same way. The page shares the texts of the invitation and the
// answer with `Rsvp`, so it loads both scopes.
export const joinRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    providers: [GroupInvitationStore],
    title: 'join.title',
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(rsvpI18n), loadI18nScope(joinI18n)],
    loadComponent: () => import('./ui/join/join').then((m) => m.Join),
  },
];
