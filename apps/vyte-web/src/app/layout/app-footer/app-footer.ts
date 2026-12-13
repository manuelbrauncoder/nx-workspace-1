import { NgOptimizedImage } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { APP_NAME } from '@core/app-name';
import { APP_VERSION } from '@core/app-version';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { APP_FOOTER_ITEMS } from '../app-nav-items';

/**
 * Who builds vyte: the portfolio of the developer, with its logo (`public/powered-by-logo.svg`, a
 * copy of the portfolio's `logo.svg`). `ref` tells the portfolio's analytics where the visit came
 * from, the link sends no referrer.
 */
const POWERED_BY = { name: 'Manuel Braun', url: 'https://manuel-braun.net/?ref=vyte' } as const;

/** The bar below every page: copyright, version, who builds vyte and the legal pages. */
@Component({
  selector: 'app-footer',
  imports: [NgOptimizedImage, RouterLink, RouterLinkActive, TranslatePipe],
  styleUrl: './app-footer.scss',
  templateUrl: './app-footer.html',
})
export class AppFooter {
  private readonly _appName = inject(APP_NAME);
  private readonly _version = inject(APP_VERSION);
  private readonly _year = new Date().getFullYear();
  private readonly _items = APP_FOOTER_ITEMS;
  private readonly _poweredBy = POWERED_BY;
}
