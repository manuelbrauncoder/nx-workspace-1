import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { AdminStore } from './state/admin.store';
import { adminHubI18n } from './ui/admin-hub/admin-hub.i18n';
import { messageListI18n } from './ui/message-list/message-list.i18n';
import { userListI18n } from './ui/user-list/user-list.i18n';

// `adminGuard` sits on the parent route in `app.routes.ts`, together with the portfolio editor.
export const adminRoutes: Routes = [
  {
    path: '',
    // The store lives as long as the feature.
    providers: [AdminStore],
    // Admin pages do not belong into a search result. Applies to every child.
    data: routeSeo({ index: false }),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'adminHub.title',
        canActivate: [loadI18nScope(adminHubI18n)],
        loadComponent: () => import('./ui/admin-hub/admin-hub').then((m) => m.AdminHub),
      },
      {
        path: 'users',
        title: 'userList.title',
        canActivate: [loadI18nScope(userListI18n)],
        loadComponent: () => import('./ui/user-list/user-list').then((m) => m.UserList),
      },
      {
        path: 'messages',
        title: 'messageList.title',
        canActivate: [loadI18nScope(messageListI18n)],
        loadComponent: () => import('./ui/message-list/message-list').then((m) => m.MessageList),
      },
    ],
  },
];
