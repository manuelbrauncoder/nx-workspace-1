// The wire format is defined once in the contract with the API. Types only, so Zod stays out of
// the bundle.
export type {
  AnalyticsSummaryDto,
  AnalyticsSummaryResponseDto,
  RecordPageViewDto as PageViewDto,
} from '@portfolio/contracts/analytics';
