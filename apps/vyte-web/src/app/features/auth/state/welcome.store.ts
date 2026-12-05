import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { AuthRepository } from '@api/auth/auth.repository';
import { DemoRepository } from '@api/demo/demo.repository';
import { asyncState } from '@core/state/async-state';

/**
 * The account link of `/welcome/:token`: whom it is for. Provided on that route only, creating
 * the account goes through `AuthStore`, which then knows who is signed in.
 */
@Service({ autoProvided: false })
export class WelcomeStore {
  private readonly _authRepository = inject(AuthRepository);
  private readonly _accountInvitesRepository = inject(AccountInvitesRepository);
  private readonly _demoRepository = inject(DemoRepository);

  private readonly _token = signal<string | undefined>(undefined);
  private readonly _invite = rxResource({
    params: () => this._token(),
    stream: ({ params: token }) => this._accountInvitesRepository.getByToken(token),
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
