import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccountInvitesApi } from '@api/account-invites/account-invites.api';
import { AuthApi } from '@api/auth/auth.api';
import { DemoApi } from '@api/demo/demo.api';
import { asyncState } from '@core/state/async-state';

/**
 * The account link of `/welcome/:token`: whom it is for. Provided on that route only, creating
 * the account goes through `AuthStore`, which then knows who is signed in.
 */
@Service({ autoProvided: false })
export class WelcomeStore {
  private readonly _authApi = inject(AuthApi);
  private readonly _accountInvitesApi = inject(AccountInvitesApi);
  private readonly _demoApi = inject(DemoApi);

  private readonly _token = signal<string | undefined>(undefined);
  private readonly _invite = rxResource({
    params: () => this._token(),
    stream: ({ params: token }) => this._accountInvitesApi.getByToken(token),
  });

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly invite = computed(() => (this._invite.hasValue() ? this._invite.value() : undefined));
  readonly inviteState = asyncState(this._invite);

  select(token: string): void {
    this._token.set(token);
  }

  reload(): void {
    this._invite.reload();
  }
}
