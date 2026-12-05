import { computed, inject, Service, signal } from '@angular/core';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { AuthRepository } from '@api/auth/auth.repository';
import { DemoRepository } from '@api/demo/demo.repository';
import { toFailure } from '@core/failure/to-failure';
import { AppLog } from '@core/log/app-log';
import { AsyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { Credentials, Demo, Me, Registration } from '../model/me';

/**
 * Who is signed in. Unlike the store of other features it is provided app-wide and not in the
 * feature routes, because the header and the guards of other features need it on every page.
 * They reach it through `public-api.ts`.
 */
@Service()
export class AuthStore {
  private readonly _authRepository = inject(AuthRepository);
  private readonly _accountInvitesRepository = inject(AccountInvitesRepository);
  private readonly _demoRepository = inject(DemoRepository);
  private readonly _log = inject(AppLog);

  private readonly _me = signal<Me | undefined>(undefined);
  private readonly _demo = signal<Demo | undefined>(undefined);

  private readonly _mutationState = signal<AsyncState>(idle());
  // Runs from the header, so it must not share its state with the forms.
  private readonly _signOutMutationState = signal<AsyncState>(idle());
  // Its button sits next to the sign-in form, so it has a state of its own.
  private readonly _demoMutationState = signal<AsyncState>(idle());

  readonly me = this._me.asReadonly();
  readonly isSignedIn = computed(() => this._me() !== undefined);
  readonly isAdmin = computed(() => this._me()?.role === 'admin');
  /** Set for a demo account: when it is deleted with everything it created. */
  readonly demo = this._demo.asReadonly();
  readonly isDemo = computed(() => this._demo() !== undefined);

  /** State of the most recent sign-in or account creation. */
  readonly mutationState = this._mutationState.asReadonly();
  readonly signOutMutationState = this._signOutMutationState.asReadonly();
  readonly demoMutationState = this._demoMutationState.asReadonly();

  /**
   * Asks the backend who is signed in. Runs once before the first render, see `provideAuth()`.
   * A backend that cannot be reached must not keep the app from starting, so a failure leaves
   * the user signed out.
   */
  async getMe(): Promise<void> {
    let me: Me | undefined;
    try {
      me = await firstValueFrom(this._authRepository.getMe());
    } catch (error) {
      this._log.warn('Could not load the session, continuing signed out.', toFailure(error));
    }

    // Without the demo the account still works, only the hints of a demo are missing.
    let demo: Demo | undefined;
    if (me) {
      try {
        demo = await firstValueFrom(this._demoRepository.get());
      } catch (error) {
        this._log.warn('Could not load the demo of the account.', toFailure(error));
      }
    }

    this._setMe(me, demo);
  }

  async signIn(credentials: Credentials): Promise<Me | undefined> {
    this._mutationState.set(loading());
    try {
      const me = await firstValueFrom(this._authRepository.signIn(credentials));
      this._setMe(me);
      this._mutationState.set(success());
      return me;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** Creates a demo account and signs it in. */
  async startDemo(): Promise<Me | undefined> {
    this._demoMutationState.set(loading());
    try {
      const { me, demo } = await firstValueFrom(this._demoRepository.start());
      this._setMe(me, demo);
      this._demoMutationState.set(success());
      return me;
    } catch (error) {
      this._demoMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** Creates the account of an account link and signs it in. Shares the state of sign-in. */
  async acceptAccountInvite(token: string, registration: Registration): Promise<Me | undefined> {
    this._mutationState.set(loading());
    try {
      const me = await firstValueFrom(this._accountInvitesRepository.accept(token, registration));
      this._setMe(me);
      this._mutationState.set(success());
      return me;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** A demo account is deleted on the way, so its place and data do not wait for the expiry. */
  async signOut(): Promise<boolean> {
    const request = this.isDemo() ? this._demoRepository.end() : this._authRepository.signOut();

    this._signOutMutationState.set(loading());
    try {
      await firstValueFrom(request);
      this._setMe(undefined);
      this._signOutMutationState.set(success());
      return true;
    } catch (error) {
      this._signOutMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Forgets the user without a request, e.g. after the backend ended the session. */
  clearMe(): void {
    this._setMe(undefined);
  }

  /** Drops the failure of an earlier sign-in, account creation or demo start. */
  resetMutations(): void {
    this._mutationState.set(idle());
    this._demoMutationState.set(idle());
  }

  /** A sign-in or a new account is never a demo, only `startDemo()` and `getMe()` say so. */
  private _setMe(me: Me | undefined, demo?: Demo): void {
    this._me.set(me);
    this._demo.set(me ? demo : undefined);
  }
}
