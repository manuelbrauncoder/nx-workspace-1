import { Component, model } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { AccountMenu } from '@features/auth/public-api';
import { LanguageToggle } from '@shared/language-toggle/language-toggle';
import { UiButton } from '@shared/ui/button/button';
import { UiIcon } from '@shared/ui/icon/icon';
import { AppLogo } from '../app-logo/app-logo';

/**
 * The bar above every page: the logo, and on wide screens the language and the account menu,
 * which holds the events, the administration and signing out. Narrow screens get a menu button
 * for the drawer instead.
 */
@Component({
  selector: 'app-header',
  imports: [AccountMenu, AppLogo, LanguageToggle, TranslatePipe, UiButton, UiIcon],
  styleUrl: './app-header.scss',
  templateUrl: './app-header.html',
})
export class AppHeader {
  /** Whether the mobile drawer is open. Set to `true` by the menu button. */
  readonly drawerOpen = model(false);
}
