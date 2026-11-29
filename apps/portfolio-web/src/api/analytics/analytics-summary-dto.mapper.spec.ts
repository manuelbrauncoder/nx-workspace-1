import { AnalyticsSummaryDtoMapper } from './analytics-summary-dto.mapper';
import { AnalyticsSummaryDto } from './analytics.dto';

const DTO: AnalyticsSummaryDto = {
  days: 7,
  views: 12,
  visits: 5,
  daily: [
    { day: '2026-11-28', views: 4, visits: 2 },
    { day: '2026-11-29', views: 8, visits: 3 },
  ],
  pages: [{ path: '/', views: 12 }],
  referrers: [
    { source: null, visits: 3 },
    { source: 'linkedin', visits: 2 },
  ],
  refs: [{ ref: 'application', visits: 2 }],
  countries: [
    { country: 'DE', visits: 4 },
    { country: null, visits: 1 },
  ],
  devices: [{ device: 'desktop', visits: 5 }],
  languages: [{ lang: 'en', visits: 5 }],
};

describe('AnalyticsSummaryDtoMapper', () => {
  const mapper = new AnalyticsSummaryDtoMapper();

  it('turns the days into dates at midnight UTC and lang into language', () => {
    const summary = mapper.toModel(DTO);

    expect(summary.daily).toEqual([
      { day: new Date('2026-11-28T00:00:00Z'), views: 4, visits: 2 },
      { day: new Date('2026-11-29T00:00:00Z'), views: 8, visits: 3 },
    ]);
    expect(summary.languages).toEqual([{ language: 'en', visits: 5 }]);
    // direct visits and unknown countries stay null
    expect(summary.referrers[0]!.source).toBeNull();
    expect(summary.countries[1]!.country).toBeNull();
  });

  it('gives the DTO back unchanged', () => {
    expect(mapper.toDto(mapper.toModel(DTO))).toEqual(DTO);
  });
});
