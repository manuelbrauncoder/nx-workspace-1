import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { UiButton } from '@shared/ui/button/button';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiMenuImports } from '@shared/ui/menu/menu';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { AuthStore } from '../../application/auth.store';
import { SIGN_IN_PATH } from '../../application/return-url';

/**
 * The account in the header: a link to the sign-in page, or a menu with the signed-in user, the
 * events, the accounts for admins and "sign out", which a demo account confirms first. Its texts are in the shared scope, because it is on every page.
 */
@Component({
  selector: 'app-account-menu',
  imports: [RouterLink, RouterLinkActive, TranslatePipe, UiButton, UiIcon, UiMenuImports],
  styleUrl: './account-menu.scss',
  templateUrl: './account-menu.html',
})
export class AccountMenu {
  private readonly _store = inject(AuthStore);
  private readonly _router = inject(Router);
  private readonly _toast = inject(UiToastService);
  private readonly _i18n = inject(I18nService);
  private readonly _confirmDialog = inject(UiConfirmDialogService);

  private readonly _signInPath = SIGN_IN_PATH;

  private async _openEvents(): Promise<void> {
    await this._router.navigateByUrl('/events');
  }

  private async _openAdmin(): Promise<void> {
    await this._router.navigateByUrl('/admin/users');
  }

  private async _signOut(): Promise<void> {
    // A demo account has no password, after signing out nobody gets back into it.
    if (this._store.isDemo() && !(await this._confirmDemoSignOut())) {
      return;
    }
    if (await this._store.signOut()) {
      this._toast.success(this._i18n.translate('auth.signedOut'));
      await this._router.navigateByUrl(SIGN_IN_PATH);
    } else {
      this._toast.error(this._i18n.translate('auth.signOutFailed'));
    }
  }

  private _confirmDemoSignOut(): Promise<boolean> {
    return this._confirmDialog.confirm({
      heading: this._i18n.translate('auth.demo.signOutHeading'),
      description: this._i18n.translate('auth.demo.signOutDescription'),
      confirmLabel: this._i18n.translate('auth.demo.signOutConfirm'),
      variant: 'destructive',
    });
  }
}
