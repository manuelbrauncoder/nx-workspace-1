import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AnalyticsRepository } from '@api/analytics/analytics.repository';
import { Observable, of } from 'rxjs';
import { countPageViews } from './count-page-views';
import { DeviceOptOut } from './device-opt-out';
import { PageViewTracker } from './page-view-tracker';

@Component({ template: '' })
class Page {}

describe('PageViewTracker', () => {
  const recordPageView = vi.fn<(view: object) => Observable<void>>(() => of(undefined));
  let ignored = false;
  let router: Router;

  beforeEach(() => {
    vi.clearAllMocks();
    ignored = false;
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            children: [
              { path: '', pathMatch: 'full', data: countPageViews(), component: Page },
              // a componentless parent hands its data to the children
              {
                path: '',
                data: countPageViews(),
                children: [{ path: 'imprint', component: Page }],
              },
              { path: 'admin', component: Page },
            ],
          },
        ]),
        { provide: AnalyticsRepository, useValue: { recordPageView } },
        { provide: DeviceOptOut, useValue: { ignored: () => ignored } },
      ],
    });
    router = TestBed.inject(Router);
    TestBed.inject(PageViewTracker).start();
  });

  afterEach(() => vi.restoreAllMocks());

  const views = () => recordPageView.mock.calls.map(([view]) => view);

  it('counts the first page as entry with referrer and source, the next one without', async () => {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.linkedin.com/feed/');

    await router.navigateByUrl('/?ref=Application&lang=de');
    await router.navigateByUrl('/imprint');

    expect(views()).toEqual([
      { path: '/', entry: true, referrer: 'linkedin.com', ref: 'application', language: 'de' },
      { path: '/imprint', entry: false, referrer: undefined, ref: undefined, language: 'de' },
    ]);
  });

  it('removes the campaign parameters from the address and keeps the rest', async () => {
    await router.navigateByUrl('/?utm_source=newsletter&utm_medium=mail&lang=de#projects');

    await vi.waitFor(() => expect(router.url).toBe('/?lang=de#projects'));
    // removing them is no new page
    expect(views()).toEqual([expect.objectContaining({ path: '/', ref: 'newsletter' })]);
  });

  it('drops a source that is no slug and a referrer of the site itself', async () => {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${location.origin}/imprint`);

    await router.navigateByUrl('/?ref=Firma%20X');

    expect(views()).toEqual([expect.objectContaining({ referrer: undefined, ref: undefined })]);
    await vi.waitFor(() => expect(router.url).toBe('/'));
  });

  it('counts only pages that opt in, and a page only once in a row', async () => {
    await router.navigateByUrl('/admin');
    await router.navigateByUrl('/');
    await router.navigateByUrl('/#projects');
    await router.navigateByUrl('/imprint');

    expect(views()).toEqual([
      expect.objectContaining({ path: '/', entry: true }),
      expect.objectContaining({ path: '/imprint', entry: false }),
    ]);
  });

  it('reports nothing from a device that is left out', async () => {
    ignored = true;

    await router.navigateByUrl('/?ref=cv');

    expect(recordPageView).not.toHaveBeenCalled();
    // the address is cleaned all the same
    await vi.waitFor(() => expect(router.url).toBe('/'));
  });
});
