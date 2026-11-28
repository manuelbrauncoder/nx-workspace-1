import { Component, computed, inject, input, signal } from '@angular/core';
import { email, form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { AppConfigService } from '@core/config/app-config';
import { I18nService } from '@core/i18n/i18n.service';
import { formatLocalDate } from '@core/i18n/local-date';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { FormText } from '@shared/form-controls/form-text/form-text';
import { UiButton } from '@shared/ui/button/button';
import { UiText } from '@shared/ui/text/text';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { AuthStore } from '../../application/auth.store';
import { safeReturnUrl } from '../../application/return-url';
import { Credentials } from '../../domain/me';

/**
 * Signs a user in on `/sign-in` and sends them on to the page they came for. With `allowDemo`
 * in the runtime config it also starts a demo account.
 */
@Component({
  selector: 'app-sign-in',
  imports: [FormField, FormRoot, TranslatePipe, FailureAlert, FormText, UiButton, UiText],
  styleUrl: './sign-in.scss',
  templateUrl: './sign-in.html',
})
export class SignIn {
  /** Query parameter, bound through `withComponentInputBinding()`. Set by `authGuard`. */
  readonly returnUrl = input<string>();

  private readonly _store = inject(AuthStore);
  private readonly _router = inject(Router);
  private readonly _toast = inject(UiToastService);
  private readonly _i18n = inject(I18nService);
  private readonly _allowDemo = inject(AppConfigService).allowDemo;

  private readonly _submitting = computed(
    () => this._store.mutationState().loadingState === 'loading',
  );
  private readonly _startingDemo = computed(
    () => this._store.demoState().loadingState === 'loading',
  );
  /** The backend answers a wrong email and a wrong password with the same 401. */
  private readonly _invalidCredentials = computed(
    () => this._store.mutationState().failure?.kind === 'unauthorized',
  );

  private readonly _credentials = signal<Credentials>({ email: '', password: '' });

  /** Submitted by `FormRoot`, which only runs the action once the form is valid. */
  private readonly _signInForm = form(
    this._credentials,
    (path) => {
      // Messages are functions, so a visible error follows the language.
      required(path.email, {
        message: () => this._i18n.translate('signIn.validation.emailRequired'),
      });
      email(path.email, {
        message: () => this._i18n.translate('signIn.validation.emailInvalid'),
      });
      required(path.password, {
        message: () => this._i18n.translate('signIn.validation.passwordRequired'),
      });
    },
    { submission: { action: () => this._signIn() } },
  );

  constructor() {
    // The store outlives the page, so a failure of an earlier attempt would still be shown.
    this._store.resetMutation();
  }

  /** A demo starts with an empty account, so it opens the form for the first event. */
  private async _startDemo(): Promise<void> {
    if (this._startingDemo()) {
      return;
    }
    if (await this._store.startDemo()) {
      // The banner sits outside the main area, a screen reader hears the date here.
      const expiresAt = this._store.demo()?.expiresAt;
      const date = expiresAt ? formatLocalDate(expiresAt, this._i18n.locale(), 'dateTime') : '';
      this._toast.success(this._i18n.translate('signIn.demo.started', { date }));
      await this._router.navigateByUrl('/events/new');
    }
  }

  private async _signIn(): Promise<void> {
    if (await this._store.signIn(this._credentials())) {
      this._toast.success(this._i18n.translate('signIn.signedIn'));
      await this._router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    }
  }
}
