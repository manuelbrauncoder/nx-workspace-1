import { computed, inject, Service, signal } from '@angular/core';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { AuthRepository } from '@api/auth/auth.repository';
import { DemoRepository } from '@api/demo/demo.repository';
import { AppLog } from '@core/log/app-log';
import { mutation } from '@core/state/mutation';
import { map } from 'rxjs';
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

  private readonly _getMeMutation = mutation();
  private readonly _mutation = mutation();
  // Runs from the header, so it must not share its state with the forms.
  private readonly _signOutMutation = mutation();
  private readonly _getDemoMutation = mutation();
  // Its button sits next to the sign-in form, so it has a state of its own.
  private readonly _demoMutation = mutation();

  readonly me = this._me.asReadonly();
  readonly isSignedIn = computed(() => this._me() !== undefined);
  readonly isAdmin = computed(() => this._me()?.role === 'admin');
  /** Set for a demo account: when it is deleted with everything it created. */
  readonly demo = this._demo.asReadonly();
  readonly isDemo = computed(() => this._demo() !== undefined);

  /** State of the most recent sign-in or account creation. */
  readonly mutationState = this._mutation.state;
  readonly signOutState = this._signOutMutation.state;
  readonly demoState = this._demoMutation.state;

  /**
   * Asks the backend who is signed in. Runs once before the first render, see `provideAuth()`.
   * A backend that cannot be reached must not keep the app from starting, so a failure leaves
   * the user signed out.
   */
  async getMe(): Promise<void> {
    const me = await this._getMeMutation.run(this._authRepository.getMe());
    const failure = this._getMeMutation.state().failure;
    if (failure) {
      this._log.warn('Could not load the session, continuing signed out.', failure);
    }
    // Without the demo the account still works, only the hints of a demo are missing.
    const demo = me ? await this._getDemoMutation.run(this._demoRepository.get()) : undefined;
    const demoFailure = this._getDemoMutation.state().failure;
    if (me && demoFailure) {
      this._log.warn('Could not load the demo of the account.', demoFailure);
    }
    this._setMe(me, demo);
  }

  async signIn(credentials: Credentials): Promise<Me | undefined> {
    const me = await this._mutation.run(this._authRepository.signIn(credentials));
    if (me) {
      this._setMe(me);
    }
    return me;
  }

  /** Creates a demo account and signs it in. */
  async startDemo(): Promise<Me | undefined> {
    const started = await this._demoMutation.run(this._demoRepository.start());
    if (started) {
      this._setMe(started.me, started.demo);
    }
    return started?.me;
  }

  /** Creates the account of an account link and signs it in. Shares the state of sign-in. */
  async acceptAccountInvite(token: string, registration: Registration): Promise<Me | undefined> {
    const me = await this._mutation.run(this._accountInvitesRepository.accept(token, registration));
    if (me) {
      this._setMe(me);
    }
    return me;
  }

  /** A demo account is deleted on the way, so its place and data do not wait for the expiry. */
  async signOut(): Promise<boolean> {
    const request = this.isDemo() ? this._demoRepository.end() : this._authRepository.signOut();
    const done = await this._signOutMutation.run(request.pipe(map(() => true)));
    if (done) {
      this._setMe(undefined);
    }
    return done ?? false;
  }

  /** Forgets the user without a request, e.g. after the backend ended the session. */
  clearMe(): void {
    this._setMe(undefined);
  }

  /** Drops the failure of an earlier sign-in, account creation or demo start. */
  resetMutation(): void {
    this._mutation.reset();
    this._demoMutation.reset();
  }

  /** A sign-in or a new account is never a demo, only `startDemo()` and `getMe()` say so. */
  private _setMe(me: Me | undefined, demo?: Demo): void {
    this._me.set(me);
    this._demo.set(me ? demo : undefined);
  }
}
