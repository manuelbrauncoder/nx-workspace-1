import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { Failure } from '@core/failure/failure';
import { Observable, of, Subject, throwError } from 'rxjs';
import { Portfolio } from '../model/portfolio';
import { PortfolioStore } from './portfolio.store';

const portfolio = (name: string): Portfolio => ({
  hero: { name, roleAccent: { de: 'Frontend', en: 'Frontend' }, role: { de: 'Dev', en: 'Dev' } },
  about: undefined,
  projects: undefined,
  skills: undefined,
  contact: undefined,
  settings: undefined,
  seo: undefined,
});

class FakePortfolioApi {
  responses: (() => Observable<Portfolio>)[] = [];
  calls = 0;

  get(): Observable<Portfolio> {
    return this.responses[this.calls++]();
  }
}

describe('PortfolioStore', () => {
  let api: FakePortfolioApi;
  let store: PortfolioStore;

  beforeEach(() => {
    api = new FakePortfolioApi();
    TestBed.configureTestingModule({
      providers: [PortfolioStore, { provide: PortfolioApi, useValue: api }],
    });
    store = TestBed.inject(PortfolioStore);
  });

  const stable = () => TestBed.inject(ApplicationRef).whenStable();

  it('requests nothing before the first visit', async () => {
    await stable();

    expect(api.calls).toBe(0);
    expect(store.hero()).toBeUndefined();
  });

  it('waits for the content on the first visit', async () => {
    const response = new Subject<Portfolio>();
    api.responses = [() => response];

    let loaded = false;
    const load = store.loadPortfolio().then(() => (loaded = true));
    // Not `whenStable()`: the pending request keeps the app from becoming stable.
    TestBed.tick();
    await Promise.resolve();
    expect(loaded).toBe(false);
    expect(store.portfolioState().loadingState).toBe('loading');

    response.next(portfolio('Ada'));
    response.complete();
    await load;

    expect(store.hero()?.name).toBe('Ada');
    expect(store.portfolioState().loadingState).toBe('success');
  });

  it('keeps the loaded content on screen while it refreshes on a later visit', async () => {
    const refresh = new Subject<Portfolio>();
    api.responses = [() => of(portfolio('Ada')), () => refresh];
    await store.loadPortfolio();

    await store.loadPortfolio();
    TestBed.tick();

    expect(store.portfolioState().loadingState).toBe('success');
    expect(store.hero()?.name).toBe('Ada');

    refresh.next(portfolio('Grace'));
    refresh.complete();
    await stable();

    expect(store.hero()?.name).toBe('Grace');
    expect(api.calls).toBe(2);
  });

  it('settles with the failure and tries again on the next visit', async () => {
    api.responses = [
      () => throwError(() => new Failure('network', 'Offline')),
      () => of(portfolio('Ada')),
    ];

    await store.loadPortfolio();
    expect(store.portfolioState().failure?.kind).toBe('network');

    await store.loadPortfolio();
    expect(store.hero()?.name).toBe('Ada');
  });
});
