import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { GameStore } from './state/game.store';
import { gamePageI18n } from './ui/game-page/game-page.i18n';

export const gameRoutes: Routes = [
  {
    path: ':id',
    // The store lives as long as the feature.
    providers: [GameStore],
    title: 'gamePage.title',
    // A game is only reachable through its link, it does not belong into a search result.
    data: routeSeo({ index: false }),
    canActivate: [loadI18nScope(gamePageI18n)],
    loadComponent: () => import('./ui/game-page/game-page').then((m) => m.GamePage),
  },
];
