import { Component, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { PlausibleConfig, PlausibleRequestPayload } from '@plausible-analytics/tracker';
import { AppConfigService } from '../config/app-config';
import { countPageViews } from './count-page-views';
import { PlausibleTracker } from './plausible-tracker';
import { providePlausible } from './provide-plausible';

const library = vi.hoisted(() => ({
  init: vi.fn<(config: PlausibleConfig) => void>(),
  track: vi.fn<(name: string, options: { url?: string }) => void>(),
}));
vi.mock('@plausible-analytics/tracker', () => library);

@Component({ template: '' })
class Page {}

const PLAUSIBLE = { domain: 'example.com', endpoint: 'https://stats.example.com/api/event' };

describe('PlausibleTracker', () => {
  let ignored: boolean;
  let referrer: string | null;
  /** What the library would send after `transformRequest`. */
  let sent: PlausibleRequestPayload[];

  /** Hands an event to `transformRequest` the way the library does, e.g. for a clicked link. */
  function emit(name: string, url = location.href): void {
    const transform = library.init.mock.calls[0][0].transformRequest!;
    const payload = transform({ n: name, u: url, d: PLAUSIBLE.domain, r: referrer });
    if (payload) sent.push(payload);
  }

  function setup({ plausible = PLAUSIBLE as typeof PLAUSIBLE | undefined, platform = 'browser' }) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', data: countPageViews(), component: Page },
          { path: 'imprint', data: countPageViews(), component: Page },
          { path: 'admin', component: Page },
        ]),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: AppConfigService, useValue: { plausible, logLevel: 'off' } },
        providePlausible({ ignored: () => () => ignored }),
      ],
    });
    return TestBed.inject(Router);
  }

  /** Navigates and waits until the library was loaded and got the event. */
  async function visit(router: Router, url: string): Promise<void> {
    const calls = library.track.mock.calls.length;
    await router.navigateByUrl(url);
    await vi.waitFor(() => expect(library.track.mock.calls.length).toBeGreaterThan(calls));
  }

  beforeEach(() => {
    vi.resetAllMocks();
    ignored = false;
    referrer = null;
    sent = [];
    library.track.mockImplementation((name, options) => emit(name, options.url));
  });

  it('reports to the configured instance and leaves page views to the router', async () => {
    await visit(setup({}), '/');

    expect(library.init).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ ...PLAUSIBLE, autoCapturePageviews: false, outboundLinks: true }),
    );
    expect(sent).toEqual([expect.objectContaining({ n: 'pageview', u: `${location.origin}/` })]);
  });

  it('does nothing without a Plausible config', async () => {
    // `undefined` would fall back to the default of `setup`
    const router = setup({ plausible: null as unknown as undefined });
    await router.navigateByUrl('/');
    TestBed.inject(PlausibleTracker).track('Contact message');
    await new Promise((resolve) => setTimeout(resolve));

    expect(library.init).not.toHaveBeenCalled();
    expect(library.track).not.toHaveBeenCalled();
  });

  it('does nothing on the server', async () => {
    await setup({ platform: 'server' }).navigateByUrl('/');
    await new Promise((resolve) => setTimeout(resolve));

    expect(library.init).not.toHaveBeenCalled();
  });

  it('keeps the source of the link and drops every other parameter', async () => {
    await visit(setup({}), '/?ref=cv&token=secret&utm_medium=pdf#projects');

    expect(sent[0].u).toBe(`${location.origin}/?ref=cv&utm_medium=pdf`);
  });

  it('counts a page once, not each jump within it or a changed query', async () => {
    const router = setup({});
    await visit(router, '/?ref=cv');
    await router.navigateByUrl('/');
    await router.navigateByUrl('/#projects');
    await visit(router, '/imprint');

    expect(sent.map(({ u }) => new URL(u).pathname)).toEqual(['/', '/imprint']);
  });

  it('drops views and link clicks of pages that do not opt in', async () => {
    const router = setup({});
    await visit(router, '/');
    emit('Outbound Link: Click');
    await visit(router, '/admin');
    emit('Outbound Link: Click');

    // the library hears of the page nevertheless, so it stops the time of the page before
    expect(library.track).toHaveBeenCalledTimes(2);
    expect(sent.map(({ n }) => n)).toEqual(['pageview', 'Outbound Link: Click']);
  });

  it('asks for every event whether the visitor is left out', async () => {
    ignored = true;
    const router = setup({});
    await visit(router, '/');
    expect(sent).toEqual([]);

    ignored = false;
    await visit(router, '/imprint');
    expect(sent).toHaveLength(1);
  });

  it.each([
    ['https://jira.example.org/browse/ABC-1?q=x', 'https://jira.example.org'],
    ['android-app://com.linkedin.android/', 'android-app://com.linkedin.android'],
    ['not a url', null],
    [null, null],
  ])('shortens the referrer %s to the site', async (given, expected) => {
    referrer = given;
    await visit(setup({}), '/');

    expect(sent[0].r).toBe(expected);
  });

  it('reports own events', async () => {
    await visit(setup({}), '/');
    TestBed.inject(PlausibleTracker).track('Contact message');

    await vi.waitFor(() => expect(sent.at(-1)?.n).toBe('Contact message'));
  });

  it('keeps the app running when the library fails', async () => {
    library.init.mockImplementation(() => {
      throw new Error('blocked');
    });
    const router = setup({});

    await expect(router.navigateByUrl('/')).resolves.toBe(true);
    await vi.waitFor(() => expect(library.init).toHaveBeenCalled());
    expect(library.track).not.toHaveBeenCalled();
  });
});
