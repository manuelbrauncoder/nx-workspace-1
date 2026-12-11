import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Seo } from '@api/seo/seo';
import { SeoApi } from '@api/seo/seo.api';
import { Failure } from '@core/failure/failure';
import { I18nService } from '@core/i18n/i18n.service';
import { AppLog } from '@core/log/app-log';
import { SeoService } from '@core/seo/seo.service';
import { Observable, of, throwError } from 'rxjs';
import { AwayTitle } from './away-title';
import { SiteSeoStore } from './site-seo.store';

const SEO: Seo = {
  title: { de: 'Titel', en: 'Title' },
  description: { de: 'Beschreibung', en: 'Description' },
  awayTitle: { de: 'Bis gleich', en: 'See you' },
  awayTitleDelaySeconds: 4,
  updatedAt: new Date('2026-12-01T09:00:00.000Z'),
};

describe('AwayTitle', () => {
  const get = vi.fn<() => Observable<Seo | undefined>>();
  const update = vi.fn((settings: Omit<Seo, 'updatedAt'>) =>
    of({ ...settings, updatedAt: new Date() }),
  );
  const setAwayTitle = vi.fn();
  const debug = vi.fn();

  function setup(response: Observable<Seo | undefined>): AwayTitle {
    vi.clearAllMocks();
    get.mockReturnValue(response);
    TestBed.configureTestingModule({
      providers: [
        { provide: SeoApi, useValue: { get, update } },
        { provide: SeoService, useValue: { setAwayTitle } },
        { provide: AppLog, useValue: { debug } },
      ],
    });
    return TestBed.inject(AwayTitle);
  }

  const stable = () => TestBed.inject(ApplicationRef).whenStable();

  it('hands the German text and the delay in milliseconds to SeoService', async () => {
    setup(of(SEO)).start();
    await stable();

    expect(setAwayTitle).toHaveBeenLastCalledWith({ title: 'Bis gleich', delayMs: 4000 });
  });

  it('shows a save in the SEO editor at once', async () => {
    setup(of(SEO)).start();
    await stable();

    await TestBed.inject(SiteSeoStore).save({
      ...SEO,
      awayTitle: { de: 'Komm zurück', en: 'Come back' },
      awayTitleDelaySeconds: 2,
    });
    await stable();

    expect(get).toHaveBeenCalledOnce();
    expect(setAwayTitle).toHaveBeenLastCalledWith({ title: 'Komm zurück', delayMs: 2000 });
  });

  it('sets no away title when none is stored', async () => {
    setup(of({ ...SEO, awayTitle: undefined })).start();
    await stable();

    expect(setAwayTitle).toHaveBeenLastCalledWith(undefined);
  });

  it('sets no away title while no settings are saved', async () => {
    setup(of(undefined)).start();
    await stable();

    expect(setAwayTitle).toHaveBeenLastCalledWith(undefined);
  });

  it('follows the language', async () => {
    setup(of(SEO)).start();
    await stable();

    await TestBed.inject(I18nService).setLanguage('en');
    await stable();

    expect(setAwayTitle).toHaveBeenLastCalledWith({ title: 'See you', delayMs: 4000 });
  });

  it('logs a failed request and sets nothing', async () => {
    setup(throwError(() => new Failure('server', 'boom', { status: 500 }))).start();
    await stable();

    expect(debug).toHaveBeenCalledWith('Away title not loaded', expect.any(Failure));
    expect(setAwayTitle).not.toHaveBeenCalled();
  });

  it('requests the settings once however often it is started', async () => {
    const awayTitle = setup(of(SEO));
    awayTitle.start();
    awayTitle.start();
    await stable();

    expect(get).toHaveBeenCalledTimes(1);
  });
});
