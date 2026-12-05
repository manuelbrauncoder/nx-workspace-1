// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export { LEGAL_PAGES, LEGAL_PAGE_MAX_LENGTH, isLegalPageName } from '@api/legal/legal-page';
export type { LegalPage, LegalPageName, LegalPages } from '@api/legal/legal-page';
