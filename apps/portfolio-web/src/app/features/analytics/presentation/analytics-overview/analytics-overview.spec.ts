import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { AsyncState, failed, loading, success } from '@core/state/async-state';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { AnalyticsStore } from '../../application/analytics.store';
import { DeviceOptOut } from '../../application/device-opt-out';
import { AnalyticsRange, AnalyticsSummary } from '../../domain/analytics';
import { AnalyticsOverview } from './analytics-overview';
import { analyticsOverviewI18n } from './analytics-overview.i18n';

const SUMMARY: AnalyticsSummary = {
  days: 7,
  views: 1234,
  visits: 56,
  daily: Array.from({ length: 7 }, (_, index) => ({
    day: new Date(Date.UTC(2026, 10, 23 + index)),
    views: index * 10,
    visits: index,
  })),
  pages: [
    { path: '/', views: 1200 },
    { path: '/imprint', views: 34 },
  ],
  referrers: [
    { source: null, visits: 40 },
    { source: 'linkedin', visits: 16 },
    { source: 'other', visits: 2 },
  ],
  refs: [{ ref: 'application', visits: 3 }],
  countries: [
    { country: 'DE', visits: 50 },
    { country: null, visits: 6 },
  ],
  devices: [
    { device: 'mobile', visits: 30 },
    { device: 'desktop', visits: 26 },
  ],
  languages: [{ language: 'de', visits: 56 }],
};

describe('AnalyticsOverview', () => {
  const summary = signal<AnalyticsSummary | undefined>(SUMMARY);
  const store = {
    days: signal<AnalyticsRange>(7),
    summary,
    summaryState: signal<AsyncState>(success()),
    setDays: vi.fn(),
    reload: vi.fn(),
  };
  const ignored = signal(false);
  const optOut = { ignored, set: vi.fn((value: boolean) => ignored.set(value)) };
  const toast = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    summary.set(SUMMARY);
    store.summaryState.set(success());
    ignored.set(false);
  });

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AnalyticsStore, useValue: store },
        { provide: DeviceOptOut, useValue: optOut },
        { provide: UiToastService, useValue: toast },
      ],
    });
    await loadI18nScopes(analyticsOverviewI18n);
    const fixture = TestBed.createComponent(AnalyticsOverview);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the totals and the top lists in words', async () => {
    const { element } = await render();

    const totals = element.querySelector('dl')!.textContent!.replace(/\s+/g, ' ');
    expect(totals).toContain('Seitenaufrufe 1.234');
    expect(totals).toContain('Besuche');
    expect(element.textContent).toContain('Direkt oder unbekannt');
    expect(element.textContent).toContain('LinkedIn');
    expect(element.textContent).toContain('Andere Seite');
    expect(element.textContent).toContain('application');
    expect(element.textContent).toContain('Deutschland');
    expect(element.textContent).toContain('Unbekannt');
    expect(element.querySelectorAll('.daily-chart__table tbody tr')).toHaveLength(7);
  });

  it('groups a year by month', async () => {
    summary.set({ ...SUMMARY, days: 365 });
    const { element } = await render();

    expect(element.textContent).toContain('Seitenaufrufe pro Monat');
    // all seven days fall into November
    expect(element.querySelectorAll('.daily-chart__table tbody tr')).toHaveLength(1);
  });

  it('switches the period', async () => {
    const { fixture, element } = await render();

    const options = Array.from(
      element.querySelectorAll<HTMLButtonElement>('app-ui-toggle-group button'),
    );
    options.find((option) => option.textContent?.includes('90 Tage'))!.click();
    await fixture.whenStable();

    expect(store.setDays).toHaveBeenCalledWith(90);
  });

  it('leaves this device out and says so', async () => {
    const { fixture, element } = await render();
    const button = element.querySelector<HTMLButtonElement>('.analytics-overview__device button')!;
    expect(button.getAttribute('aria-pressed')).toBe('false');

    button.click();
    await fixture.whenStable();

    expect(optOut.set).toHaveBeenCalledWith(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(element.textContent).toContain('zählen nicht, auch ohne Anmeldung');
    expect(toast.success).toHaveBeenCalledWith('Dieses Gerät wird nicht mehr gezählt');
  });

  it('is accessible', async () => {
    const { element } = await render();
    element.querySelector('details')!.open = true;

    await expect(element).toBeAccessible();
  });

  it('is accessible without data and with this device left out', async () => {
    summary.set({
      ...SUMMARY,
      views: 0,
      visits: 0,
      pages: [],
      referrers: [],
      refs: [],
      countries: [],
      devices: [],
      languages: [],
    });
    ignored.set(true);
    const { element } = await render();

    expect(element.textContent).toContain('Noch keine Besuche über einen Link mit Quelle');
    await expect(element).toBeAccessible();
  });

  it.each([
    ['loading', loading()],
    ['failed', failed(new Failure('server', 'Server error'))],
  ])('is accessible while %s', async (_name, state) => {
    store.summaryState.set(state);
    summary.set(undefined);
    const { element } = await render();

    await expect(element).toBeAccessible();
  });
});
