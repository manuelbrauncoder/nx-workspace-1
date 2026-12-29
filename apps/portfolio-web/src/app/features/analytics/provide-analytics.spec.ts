import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PlausibleTracker, type PlausibleTrackerOptions } from '@core/analytics/plausible-tracker';
import { AuthStore } from '@features/auth/public-api';
import { provideAnalytics } from './provide-analytics';
import { DeviceOptOut } from './state/device-opt-out';
import { PageViewTracker } from './state/page-view-tracker';

describe('provideAnalytics', () => {
  const startOwn = vi.fn();
  const startPlausible = vi.fn<(options: PlausibleTrackerOptions) => void>();
  const isAdmin = signal(false);
  const ignoredDevice = signal(false);

  function setup(platform = 'browser'): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: platform },
        { provide: PageViewTracker, useValue: { start: startOwn } },
        { provide: PlausibleTracker, useValue: { start: startPlausible } },
        { provide: AuthStore, useValue: { isAdmin } },
        { provide: DeviceOptOut, useValue: { ignored: ignoredDevice } },
        provideAnalytics(),
      ],
    });
    TestBed.inject(PLATFORM_ID);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    isAdmin.set(false);
    ignoredDevice.set(false);
  });

  it('starts both counters in the browser', () => {
    setup();

    expect(startOwn).toHaveBeenCalledOnce();
    expect(startPlausible).toHaveBeenCalledOnce();
  });

  it('starts none on the server', () => {
    setup('server');

    expect(startOwn).not.toHaveBeenCalled();
    expect(startPlausible).not.toHaveBeenCalled();
  });

  it('leaves a signed-in admin and an opted-out device out of Plausible', () => {
    setup();
    const ignored = startPlausible.mock.calls[0][0].ignored!;

    expect(ignored()).toBe(false);
    isAdmin.set(true);
    expect(ignored()).toBe(true);
    isAdmin.set(false);
    ignoredDevice.set(true);
    expect(ignored()).toBe(true);
  });
});
