import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '@core/config/app-config';
import { firstValueFrom } from 'rxjs';
import { AnalyticsSummaryDto } from './analytics.dto';
import { AnalyticsRepository } from './analytics.repository';

describe('AnalyticsRepository', () => {
  let repository: AnalyticsRepository;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.com' } },
      ],
    });
    repository = TestBed.inject(AnalyticsRepository);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('posts an entry with its referrer and ref', async () => {
    const sent = firstValueFrom(
      repository.recordPageView({
        path: '/',
        entry: true,
        referrer: 'linkedin.com',
        ref: 'application',
        language: 'de',
      }),
    );
    const request = backend.expectOne('https://api.example.com/analytics/page-views');
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      path: '/',
      entry: true,
      referrer: 'linkedin.com',
      ref: 'application',
      lang: 'de',
    });
    await expect(sent).resolves.toBeUndefined();
  });

  it('leaves out referrer and ref of a later page and what is not set', async () => {
    void firstValueFrom(
      repository.recordPageView({
        path: '/imprint',
        entry: false,
        referrer: 'linkedin.com',
        ref: 'cv',
        language: 'en',
      }),
    );
    void firstValueFrom(repository.recordPageView({ path: '/', entry: true, language: 'en' }));
    const [later, entry] = backend.match('https://api.example.com/analytics/page-views');

    expect(later!.request.body).toEqual({ path: '/imprint', entry: false, lang: 'en' });
    expect(entry!.request.body).toEqual({ path: '/', entry: true, lang: 'en' });
    later!.flush(null, { status: 204, statusText: 'No Content' });
    entry!.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('loads the totals of a period and maps the days to dates', async () => {
    const DTO: AnalyticsSummaryDto = {
      days: 7,
      views: 5,
      visits: 3,
      daily: [{ day: '2026-11-29', views: 5, visits: 3 }],
      pages: [{ path: '/', views: 5 }],
      referrers: [{ source: null, visits: 3 }],
      refs: [{ ref: 'cv', visits: 1 }],
      countries: [{ country: 'DE', visits: 3 }],
      devices: [{ device: 'mobile', visits: 3 }],
      languages: [{ lang: 'de', visits: 3 }],
    };
    const summary = firstValueFrom(repository.getSummary(7));
    const request = backend.expectOne('https://api.example.com/analytics/summary?days=7');
    request.flush({ summary: DTO });

    expect(request.request.method).toBe('GET');
    expect(await summary).toEqual({
      ...DTO,
      daily: [{ day: new Date('2026-11-29T00:00:00Z'), views: 5, visits: 3 }],
      languages: [{ language: 'de', visits: 3 }],
    });
  });
});
