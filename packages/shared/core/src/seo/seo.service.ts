import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { APP_NAME } from '../app-name';
import { AppConfigService } from '../config/app-config';
import { I18nService } from '../i18n/i18n.service';
import { TranslationKey } from '../i18n/translation-key';
import { RouteSeo } from './route-seo';

declare module '../i18n/translation-key' {
  interface I18nSharedTexts {
    /** Every app provides these in its shared texts. */
    seo: { defaultDescription: string; imageAlt: string };
  }
}

/** Preview image for shared links, used unless a route or page names another one. */
const DEFAULT_IMAGE = { path: '/og-image.png', width: 1200, height: 630 };

/** What the router knows about the active page. */
export interface ActiveRouteSeo {
  /** The `title` of the route, a translation key. */
  titleKey: string | undefined;
  /** Path of the page without query and fragment, e.g. `/notes/42`. */
  path: string;
  seo: RouteSeo;
}

/** Tab title while the visitor looks at another tab or has minimized the window. */
export interface AwayTitle {
  /** Final text, not a translation key. */
  title: string;
  /** How long the tab stays hidden before it shows the text, so a quick look elsewhere does not. */
  delayMs: number;
}

/** Preview image for shared links that a page takes from its loaded data. */
export interface PageSeoImage {
  /** Absolute address, e.g. an image on the backend. */
  url: string;
  width: number;
  height: number;
  alt: string;
}

/** Meta data a page takes from its loaded data. Texts are final, not translation keys. */
export interface PageSeo {
  title?: string;
  description?: string;
  image?: PageSeoImage;
}

/**
 * Writes title, description, robots, canonical and social tags of the active page into the
 * document head, on the server and in the browser. Routes feed it through `routeSeo()`, pages
 * with loaded data through `injectPageSeo()`. Nothing else touches these tags.
 *
 * With `setAwayTitle()` the tab shows another text once it has been hidden for a moment. The
 * title of the active page is kept up to date in the meantime and comes back when the tab is
 * visible again. A tab opened in the background keeps its page title until it has been seen.
 */
@Service()
export class SeoService {
  private readonly _title = inject(Title);
  private readonly _meta = inject(Meta);
  private readonly _document = inject(DOCUMENT);
  private readonly _i18n = inject(I18nService);
  private readonly _config = inject(AppConfigService);
  private readonly _appName = inject(APP_NAME);
  private readonly _destroyRef = inject(DestroyRef);

  private readonly _route = signal<ActiveRouteSeo | undefined>(undefined);
  private readonly _page = signal<PageSeo | undefined>(undefined);

  /** Title of the active page, also while the tab shows the away title. */
  private _pageTitle: string | undefined;
  /** No signal: a hidden tab only swaps the title, it does not render the other tags again. */
  private _hidden = false;
  /** A tab opened in the background has not been seen yet and keeps the page title. */
  private _seen = false;
  private _awayTimer: ReturnType<typeof setTimeout> | undefined;
  /** Set in the browser only. */
  private _onVisibilityChange: (() => void) | undefined;
  private _awayTitle: AwayTitle | undefined;

  constructor() {
    // Keeps the tags in the active language.
    effect(() => this._render());
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      this._watchVisibility();
    }
  }

  /** Called by `SeoTitleStrategy` after every navigation. */
  setRoute(route: ActiveRouteSeo): void {
    this._route.set(route);
    this._renderNow();
  }

  /** Called by `injectPageSeo()`. `undefined` falls back to what the route says. */
  setPage(page: PageSeo | undefined): void {
    this._page.set(page);
    this._renderNow();
  }

  /**
   * Text of the tab while it is hidden, `undefined` for none. Takes effect at once, also while
   * the away title is shown. Only the browser hides tabs, on the server it changes nothing.
   */
  setAwayTitle(awayTitle: AwayTitle | undefined): void {
    this._awayTitle = awayTitle;
    this._applyTitle();
    // It may arrive after the tab was hidden: the timer starts now (or stops without a title).
    if (!this._hidden) {
      this._onVisibilityChange?.();
    }
  }

  /** Not left to the effect alone, so the tags are set before the server serializes the page. */
  private _renderNow(): void {
    untracked(() => this._render());
  }

  private _render(): void {
    const route = this._route();
    const page = this._page();
    // Before the first navigation there is no page to describe.
    if (!route) {
      return;
    }

    const pageTitle =
      page?.title ??
      // A route title is a plain string, the keys are checked where the scope is defined.
      (route.titleKey ? this._i18n.translate(route.titleKey as TranslationKey) : undefined);
    const title = pageTitle ? `${pageTitle} | ${this._appName}` : this._appName;
    const description =
      page?.description || this._i18n.translate(route.seo.description ?? 'seo.defaultDescription');
    const url = this._config.siteUrl + route.path;
    const indexable = this._config.allowIndexing && route.seo.index !== false;

    this._pageTitle = title;
    this._applyTitle();
    this._setCanonical(url);
    this._setName('description', description);
    this._setName('robots', indexable ? 'index, follow' : 'noindex, nofollow');
    this._setName('twitter:card', 'summary_large_image');
    this._setProperty('og:type', 'website');
    this._setProperty('og:site_name', this._appName);
    this._setProperty('og:locale', this._i18n.locale().replace('-', '_'));
    this._setProperty('og:title', title);
    this._setProperty('og:description', description);
    this._setProperty('og:url', url);
    const image = page?.image ?? this._routeImage(route.seo.image);
    this._setProperty('og:image', image.url);
    // Not every preview falls back to `og:image`.
    this._setName('twitter:image', image.url);
    this._setProperty('og:image:alt', image.alt);
    this._setProperty('og:image:width', image.width?.toString());
    this._setProperty('og:image:height', image.height?.toString());
  }

  /** The away title while the tab is hidden, otherwise the title of the active page. */
  private _applyTitle(): void {
    // Before the first navigation the title of `index.html` stays.
    if (!this._pageTitle) {
      return;
    }
    const away = this._hidden ? this._awayTitle : undefined;
    this._title.setTitle(away ? away.title : this._pageTitle);
  }

  private _watchVisibility(): void {
    const onChange = (this._onVisibilityChange = () => {
      clearTimeout(this._awayTimer);
      if (!this._document.hidden) {
        this._seen = true;
        this._setHidden(false);
      } else if (this._seen && this._awayTitle) {
        this._awayTimer = setTimeout(() => this._setHidden(true), this._awayTitle.delayMs);
      }
    });
    onChange();
    this._document.addEventListener('visibilitychange', onChange);
    this._destroyRef.onDestroy(() => {
      clearTimeout(this._awayTimer);
      this._document.removeEventListener('visibilitychange', onChange);
    });
  }

  private _setHidden(hidden: boolean): void {
    this._hidden = hidden;
    this._applyTitle();
  }

  /** The size is only known for the default image. */
  private _routeImage(path = DEFAULT_IMAGE.path): Partial<PageSeoImage> & { url: string } {
    const isDefault = path === DEFAULT_IMAGE.path;
    return {
      url: this._config.siteUrl + path,
      alt: this._i18n.translate('seo.imageAlt'),
      width: isDefault ? DEFAULT_IMAGE.width : undefined,
      height: isDefault ? DEFAULT_IMAGE.height : undefined,
    };
  }

  private _setName(name: string, content: string): void {
    this._meta.updateTag({ name, content });
  }

  private _setProperty(property: string, content: string | undefined): void {
    if (content === undefined) {
      this._meta.removeTag(`property="${property}"`);
    } else {
      this._meta.updateTag({ property, content });
    }
  }

  private _setCanonical(url: string): void {
    let link = this._document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this._document.createElement('link');
      link.rel = 'canonical';
      this._document.head.appendChild(link);
    }
    link.href = url;
  }
}
