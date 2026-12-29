import { Routes } from '@angular/router';
import { countPageViews } from '@core/analytics/count-page-views';
import { routeSeo } from '@core/seo/route-seo';
import { adminGuard } from '@features/auth/public-api';
import { AppShell } from './layout/app-shell/app-shell';

export const routes: Routes = [
  {
    path: '',
    component: AppShell,
    children: [
      {
        // The portfolio on the start page.
        path: '',
        pathMatch: 'full',
        // Public pages opt in to the page view counters, see `PageViewTracker` and `PlausibleTracker`.
        data: countPageViews(),
        loadChildren: () =>
          import('./features/portfolio/portfolio.routes').then((m) => m.portfolioRoutes),
      },
      {
        path: 'showcase',
        loadChildren: () =>
          import('./features/showcase/showcase.routes').then((m) => m.showcaseRoutes),
      },
      {
        // The admin area: users, messages, analytics, the editors of the start page, the legal pages
        // and the SEO settings, and the image library. Guarded once here.
        path: 'admin',
        canActivate: [adminGuard],
        children: [
          {
            path: 'portfolio',
            loadChildren: () =>
              import('./features/portfolio-editor/portfolio-editor.routes').then(
                (m) => m.portfolioEditorRoutes,
              ),
          },
          {
            path: 'analytics',
            loadChildren: () =>
              import('./features/analytics/analytics.routes').then((m) => m.analyticsRoutes),
          },
          {
            path: 'legal',
            loadChildren: () =>
              import('./features/legal-editor/legal-editor.routes').then(
                (m) => m.legalEditorRoutes,
              ),
          },
          {
            path: 'seo',
            loadChildren: () =>
              import('./features/site-seo/site-seo.routes').then((m) => m.siteSeoRoutes),
          },
          {
            path: 'media',
            loadChildren: () => import('./features/media/media.routes').then((m) => m.mediaRoutes),
          },
          {
            path: '',
            loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
          },
        ],
      },
      {
        // `/sign-in` and `/sign-up`.
        path: '',
        loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
      },
      {
        // Legal pages sit at the top level, e.g. `/impressum`.
        path: '',
        data: countPageViews(),
        loadChildren: () => import('./features/legal/legal.routes').then((m) => m.legalRoutes),
      },
      {
        // Last, so it only takes what no other route matched. The page answers with status 404.
        path: '**',
        title: 'notFound.title',
        data: routeSeo({ index: false }),
        loadComponent: () => import('./layout/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
