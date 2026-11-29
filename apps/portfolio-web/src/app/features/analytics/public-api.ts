// The one file of this feature that the app config and the routes may import. Everything else
// of the feature stays private. No routes here, they would end up in the initial bundle.
export { countPageViews } from './application/count-page-views';
export { provideAnalytics } from './provide-analytics';
