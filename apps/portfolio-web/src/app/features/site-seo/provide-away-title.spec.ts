import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '@core/config/app-config';
import { provideAwayTitle } from './provide-away-title';
import { AwayTitle } from './state/away-title';

describe('provideAwayTitle', () => {
  function setup(platform: 'browser' | 'server') {
    let finishLoading!: () => void;
    const loaded = new Promise<void>((resolve) => (finishLoading = resolve));
    const config = { load: vi.fn(() => loaded) };
    const awayTitle = { start: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideAwayTitle(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: AppConfigService, useValue: config },
        { provide: AwayTitle, useValue: awayTitle },
      ],
    });
    return { awayTitle, finishLoading };
  }

  it('starts the away title only once the runtime config is loaded', async () => {
    const { awayTitle, finishLoading } = setup('browser');
    // The first inject runs the app initializers.
    TestBed.inject(AwayTitle);
    await Promise.resolve();
    expect(awayTitle.start).not.toHaveBeenCalled();

    finishLoading();
    await vi.waitFor(() => expect(awayTitle.start).toHaveBeenCalledOnce());
  });

  it('does nothing on the server', async () => {
    const { awayTitle, finishLoading } = setup('server');
    finishLoading();
    TestBed.inject(AwayTitle);
    await Promise.resolve();

    expect(awayTitle.start).not.toHaveBeenCalled();
  });
});
