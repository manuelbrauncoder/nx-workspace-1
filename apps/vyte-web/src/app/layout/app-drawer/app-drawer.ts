import { Component, model } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { AccountMenu } from '@features/auth/public-api';
import { LanguageToggle } from '@shared/language-toggle/language-toggle';
import { UiSheet } from '@shared/ui/sheet/sheet';
import { AppLogo } from '../app-logo/app-logo';

/**
 * The menu of narrow screens: the account with its avatar, the events, the administration and
 * signing out (or the link to sign in), and the language at the bottom.
 */
@Component({
  selector: 'app-drawer',
  imports: [AccountMenu, AppLogo, LanguageToggle, TranslatePipe, UiSheet],
  styleUrl: './app-drawer.scss',
  templateUrl: './app-drawer.html',
})
export class AppDrawer {
  readonly open = model(false);

  /** Closes the drawer when one of its links was activated, also one to the open page. */
  private _closeOnLink(event: Event): void {
    if (event.target instanceof Element && event.target.closest('a')) {
      this.open.set(false);
    }
  }
}
