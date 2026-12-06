import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { shellLayout } from '@core/layout/shell-layout';
import { routeSeo } from '@core/seo/route-seo';
import { ContactStore } from './state/contact.store';
import { loadPortfolio } from './state/load-portfolio.guard';
import { PortfolioStore } from './state/portfolio.store';
import { portfolioHomeI18n } from './ui/portfolio-home/portfolio-home.i18n';

export const portfolioRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    // The stores live as long as the feature.
    providers: [PortfolioStore, ContactStore],
    title: 'portfolioHome.title',
    // The sections run across the full width, each brings its own container. Title and
    // description of the route apply until the content with its own SEO texts is loaded.
    data: {
      ...routeSeo({ description: 'portfolioHome.description' }),
      ...shellLayout('full-bleed'),
    },
    canActivate: [loadI18nScope(portfolioHomeI18n), loadPortfolio],
    loadComponent: () => import('./ui/portfolio-home/portfolio-home').then((m) => m.PortfolioHome),
  },
];
