// The one file of this feature that the app shell and other features may import, see
// `eslint.config.js`. Everything else of the feature stays private.
export type { Me, MeRole } from './model/me';
export { provideAuth } from './provide-auth';
export { adminGuard, authGuard, guestGuard } from './state/auth.guards';
export { AuthStore } from './state/auth.store';
export { sessionExpiredInterceptor } from './state/session-expired.interceptor';
export { injectAccountActions, type AccountActions } from './ui/account-actions';
export { AccountMenu } from './ui/account-menu/account-menu';
