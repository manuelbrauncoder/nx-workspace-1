import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SeoApi } from '@api/seo/seo.api';
import { Failure } from '@core/failure/failure';
import { Observable, of, throwError } from 'rxjs';
import { Seo, SeoSettings } from '../model/seo';
import { SiteSeoStore } from './site-seo.store';

const STORED: Seo = {
  title: { de: 'Titel', en: 'Title' },
  description: { de: 'Beschreibung', en: 'Description' },
  awayTitleDelaySeconds: 3,
  updatedAt: new Date('2026-12-01T09:00:00.000Z'),
};

const SETTINGS: SeoSettings = {
  title: { de: 'Neu', en: 'New' },
  description: { de: 'Neu beschrieben', en: 'New description' },
  awayTitle: { de: 'Bis gleich', en: 'See you' },
  awayTitleDelaySeconds: 5,
};

describe('SiteSeoStore', () => {
  const api = {
    get: vi.fn<() => Observable<Seo | undefined>>(),
    update: vi.fn<(settings: SeoSettings) => Observable<Seo>>(),
  };

  function setup(stored: Seo | 'none' | 'stored' = 'stored'): SiteSeoStore {
    api.get
      .mockReset()
      .mockReturnValue(of(stored === 'stored' ? STORED : stored === 'none' ? undefined : stored));
    api.update
      .mockReset()
      .mockImplementation((settings) =>
        of({ ...settings, updatedAt: new Date('2026-12-02T09:00:00.000Z') }),
      );
    TestBed.configureTestingModule({
      providers: [{ provide: SeoApi, useValue: api }],
    });
    const store = TestBed.inject(SiteSeoStore);
    store.load();
    return store;
  }

  const stable = () => TestBed.inject(ApplicationRef).whenStable();

  it('loads nothing until something asks for the settings', async () => {
    api.get.mockReset().mockReturnValue(of(STORED));
    TestBed.configureTestingModule({ providers: [{ provide: SeoApi, useValue: api }] });
    const store = TestBed.inject(SiteSeoStore);
    await stable();
    expect(api.get).not.toHaveBeenCalled();

    store.load();
    store.load();
    await stable();
    expect(api.get).toHaveBeenCalledOnce();
    expect(store.seo()).toEqual(STORED);
  });

  it('loads the stored settings', async () => {
    const store = setup();
    await stable();

    expect(store.seoState().loadingState).toBe('success');
    expect(store.seo()).toEqual(STORED);
  });

  it('has no settings while none are saved', async () => {
    const store = setup('none');
    await stable();

    expect(store.seoState().loadingState).toBe('success');
    expect(store.seo()).toBeUndefined();
  });

  it('reports a failed load without throwing', async () => {
    const store = setup();
    api.get.mockReturnValue(throwError(() => new Failure('server', 'boom', { status: 500 })));
    store.reload();
    await stable();

    expect(store.seoState().loadingState).toBe('failure');
    expect(store.seo()).toBeUndefined();
  });

  it('replaces the settings with the saved ones', async () => {
    const store = setup();
    await stable();

    expect(await store.save(SETTINGS)).toBe(true);

    expect(api.update).toHaveBeenCalledWith(SETTINGS);
    expect(store.seo()).toMatchObject(SETTINGS);
    expect(store.mutationState().loadingState).toBe('success');
    expect(store.seoState().loadingState).toBe('success');
  });

  it('creates the settings on the first save', async () => {
    const store = setup('none');
    await stable();

    await store.save(SETTINGS);

    expect(store.seo()).toMatchObject(SETTINGS);
  });

  it('keeps the stored settings when saving fails', async () => {
    const store = setup();
    await stable();
    api.update.mockReturnValue(throwError(() => new Failure('forbidden', 'no', { status: 403 })));

    expect(await store.save(SETTINGS)).toBe(false);

    expect(store.seo()).toEqual(STORED);
    expect(store.mutationState().loadingState).toBe('failure');
    expect(store.mutationState().failure?.kind).toBe('forbidden');
  });

  it('drops an earlier failure on resetMutations', async () => {
    const store = setup();
    await stable();
    api.update.mockReturnValue(throwError(() => new Failure('server', 'boom', { status: 500 })));
    await store.save(SETTINGS);

    store.resetMutations();

    expect(store.mutationState().loadingState).toBe('idle');
    expect(store.mutationState().failure).toBeUndefined();
  });
});
