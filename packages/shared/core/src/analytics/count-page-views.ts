import { ActivatedRouteSnapshot, Data } from '@angular/router';

const COUNT_PAGE_VIEWS = 'countPageViews';

/**
 * Route data for public pages whose views are counted, by `PlausibleTracker` and an own counter of the app. Opt-in, so a new private page is not
 * counted by accident. Children with an empty path or of a parent without component inherit it.
 *
 * @example
 * { path: '', data: countPageViews(), loadChildren: () => import('./features/legal/legal.routes') }
 */
export function countPageViews(): Data {
  return { [COUNT_PAGE_VIEWS]: true };
}

/** Whether the page the router shows, i.e. its innermost route, counts. */
export function countsPageViews(root: ActivatedRouteSnapshot): boolean {
  let route = root;
  while (route.firstChild) route = route.firstChild;
  return route.data[COUNT_PAGE_VIEWS] === true;
}
