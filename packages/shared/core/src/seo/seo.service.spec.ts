import { Component, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AppConfigService } from '../config/app-config';
import { I18nService } from '../i18n/i18n.service';
import { injectPageSeo } from './inject-page-seo';
import { provideSeo } from './provide-seo';
import { routeSeo } from './route-seo';
import { AwayTitle, SeoService } from './seo.service';

@Component({ selector: 'app-page', template: '' })
class Page {}

@Component({ selector: 'app-data-page', template: '' })
class DataPage {
  constructor() {
    injectPageSeo(() => ({
      title: 'Einkauf',
      description: 'Milch und Brot',
      image: { url: 'https://api.example.com/media/1', width: 800, height: 420, alt: 'Korb' },
    }));
  }
}

describe('SeoService', () => {
  let router: Router;
  let meta: Meta;

  const content = (selector: string) => meta.getTag(selector)?.content;
  const canonical = () =>
    document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute('href');

  const title = () => TestBed.inject(Title).getTitle();

  /** Hides or shows the tab the way the browser does. */
  function setHidden(hidden: boolean): void {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  function setup({
    allowIndexing = true,
    platform = 'browser',
  }: { allowIndexing?: boolean; platform?: string } = {}): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'internal',
            data: routeSeo({ index: false }),
            children: [{ path: 'page', title: 'test.close', component: Page }],
          },
          {
            path: 'described',
            title: 'test.cancel',
            data: routeSeo({ description: 'test.retry', image: '/other.png' }),
            component: Page,
          },
          { path: 'data', title: 'test.cancel', component: DataPage },
          { path: 'plain', title: 'test.cancel', component: Page },
        ]),
        provideSeo(),
        { provide: PLATFORM_ID, useValue: platform },
        {
          provide: AppConfigService,
          useValue: { siteUrl: 'https://example.com', allowIndexing },
        },
      ],
    });
    router = TestBed.inject(Router);
    meta = TestBed.inject(Meta);
  }

  afterEach(() => {
    // Back to the value of the prototype.
    delete (document as { hidden?: boolean }).hidden;
    document.head
      .querySelectorAll('meta[name], meta[property], link[rel="canonical"]')
      .forEach((tag) => tag.remove());
  });

  it('writes title, description and social tags of a route', async () => {
    setup();
    await router.navigateByUrl('/plain');

    expect(TestBed.inject(Title).getTitle()).toBe('Abbrechen | test-app');
    expect(content('name="description"')).toContain('Beschreibung der Test-App');
    expect(content('name="robots"')).toBe('index, follow');
    expect(content('property="og:title"')).toBe('Abbrechen | test-app');
    expect(content('property="og:url"')).toBe('https://example.com/plain');
    expect(content('property="og:locale"')).toBe('de_DE');
    expect(content('property="og:image"')).toBe('https://example.com/og-image.png');
    expect(content('property="og:image:width"')).toBe('1200');
    expect(content('name="twitter:image"')).toBe('https://example.com/og-image.png');
    expect(content('name="twitter:card"')).toBe('summary_large_image');
  });

  it('uses description and image of the route', async () => {
    setup();
    await router.navigateByUrl('/described');

    expect(content('name="description"')).toBe('Erneut versuchen');
    expect(content('property="og:image"')).toBe('https://example.com/other.png');
    expect(content('property="og:image:width"')).toBeUndefined();
  });

  it('leaves query and fragment out of the canonical URL', async () => {
    setup();
    await router.navigateByUrl('/plain?page=2#top');

    expect(canonical()).toBe('https://example.com/plain');
  });

  it('keeps a page out of the index when a parent route says so', async () => {
    setup();
    await router.navigateByUrl('/internal/page');

    expect(content('name="robots"')).toBe('noindex, nofollow');
  });

  it('keeps every page out of the index when the deployment does not allow indexing', async () => {
    setup({ allowIndexing: false });
    await router.navigateByUrl('/plain');

    expect(content('name="robots"')).toBe('noindex, nofollow');
  });

  it('takes title and description from the page and drops them when it is left', async () => {
    setup();
    const harness = await RouterTestingHarness.create('/data');

    expect(TestBed.inject(Title).getTitle()).toBe('Einkauf | test-app');
    expect(content('name="description"')).toBe('Milch und Brot');
    expect(content('property="og:image"')).toBe('https://api.example.com/media/1');
    expect(content('property="og:image:width"')).toBe('800');
    expect(content('property="og:image:alt"')).toBe('Korb');

    await harness.navigateByUrl('/plain');

    expect(TestBed.inject(Title).getTitle()).toBe('Abbrechen | test-app');
    expect(content('name="description"')).toContain('Beschreibung der Test-App');
    expect(content('property="og:image"')).toBe('https://example.com/og-image.png');
  });

  it('follows a language switch', async () => {
    setup();
    await router.navigateByUrl('/plain');
    await TestBed.inject(I18nService).setLanguage('en');
    TestBed.tick();

    expect(TestBed.inject(Title).getTitle()).toBe('Cancel | test-app');
    expect(content('property="og:locale"')).toBe('en_GB');
  });

  describe('away title', () => {
    const away: AwayTitle = { title: 'Bis gleich', delayMs: 3000 };
    const setAwayTitle = (awayTitle: AwayTitle | undefined) =>
      TestBed.inject(SeoService).setAwayTitle(awayTitle);

    beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => vi.useRealTimers());

    it('shows the away title once the tab was hidden for its delay', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);

      setHidden(true);
      vi.advanceTimersByTime(2999);
      expect(title()).toBe('Abbrechen | test-app');

      vi.advanceTimersByTime(1);
      expect(title()).toBe('Bis gleich');
      // Shared links still get the title of the page.
      expect(content('property="og:title"')).toBe('Abbrechen | test-app');

      setHidden(false);
      expect(title()).toBe('Abbrechen | test-app');
    });

    it('waits as long as the away title asks for', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle({ title: 'Bis gleich', delayMs: 10_000 });

      setHidden(true);
      vi.advanceTimersByTime(9999);
      expect(title()).toBe('Abbrechen | test-app');

      vi.advanceTimersByTime(1);
      expect(title()).toBe('Bis gleich');
    });

    it('keeps the page title when the visitor comes back quickly', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);

      setHidden(true);
      vi.advanceTimersByTime(2000);
      setHidden(false);
      vi.advanceTimersByTime(2000);

      expect(title()).toBe('Abbrechen | test-app');
    });

    it('brings back the title of the page navigated to while the tab was hidden', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);
      setHidden(true);
      vi.advanceTimersByTime(3000);

      await router.navigateByUrl('/internal/page');
      expect(title()).toBe('Bis gleich');

      setHidden(false);
      expect(title()).toBe('Schließen | test-app');
    });

    it('shows a changed away title at once and the page title once it is removed', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);
      setHidden(true);
      vi.advanceTimersByTime(3000);

      setAwayTitle({ title: 'See you', delayMs: 3000 });
      expect(title()).toBe('See you');

      setAwayTitle(undefined);
      expect(title()).toBe('Abbrechen | test-app');
    });

    it('starts the delay when the away title arrives after the tab was hidden', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setHidden(true);
      vi.advanceTimersByTime(5000);

      setAwayTitle(away);
      vi.advanceTimersByTime(2999);
      expect(title()).toBe('Abbrechen | test-app');
      vi.advanceTimersByTime(1);
      expect(title()).toBe('Bis gleich');
    });

    it('does not show an away title removed during the delay', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);
      setHidden(true);
      vi.advanceTimersByTime(2000);

      setAwayTitle(undefined);
      setAwayTitle({ title: 'See you', delayMs: 60_000 });
      vi.advanceTimersByTime(1000);
      expect(title()).toBe('Abbrechen | test-app');
    });

    it('keeps the page title of a tab opened in the background until it was seen', async () => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);
      vi.advanceTimersByTime(3000);
      expect(title()).toBe('Abbrechen | test-app');

      setHidden(false);
      setHidden(true);
      vi.advanceTimersByTime(3000);
      expect(title()).toBe('Bis gleich');
    });

    it('keeps the page title without an away title', async () => {
      setup();
      await router.navigateByUrl('/plain');

      setHidden(true);
      vi.advanceTimersByTime(3000);
      expect(title()).toBe('Abbrechen | test-app');
    });

    it('does not listen on the server', async () => {
      setup({ platform: 'server' });
      await router.navigateByUrl('/plain');
      setAwayTitle(away);

      setHidden(true);
      vi.advanceTimersByTime(3000);
      expect(title()).toBe('Abbrechen | test-app');
    });

    it('stops the timer and the listener when the app is destroyed', async () => {
      setup();
      await router.navigateByUrl('/plain');
      setAwayTitle(away);
      setHidden(true);
      TestBed.resetTestingModule();

      vi.advanceTimersByTime(3000);
      expect(document.title).toBe('Abbrechen | test-app');

      setHidden(false);
      setHidden(true);
      vi.advanceTimersByTime(3000);
      expect(document.title).toBe('Abbrechen | test-app');
    });
  });
});
