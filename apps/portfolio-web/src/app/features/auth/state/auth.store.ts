import { computed, inject, Service, signal } from '@angular/core';
import { AuthRepository } from '@api/auth/auth.repository';
import { toFailure } from '@core/failure/to-failure';
import { AppLog } from '@core/log/app-log';
import { AsyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { Credentials, Me, Registration } from '../model/me';

/**
 * Who is signed in. Unlike the store of other features it is provided app-wide and not in the
 * feature routes, because the header and the guards of other features need it on every page.
 * They reach it through `public-api.ts`.
 */
@Service()
export class AuthStore {
  private readonly _authRepository = inject(AuthRepository);
  private readonly _log = inject(AppLog);

  private readonly _me = signal<Me | undefined>(undefined);

  private readonly _mutationState = signal<AsyncState>(idle());
  // Runs from the header, so it must not share its state with the forms.
  private readonly _signOutMutationState = signal<AsyncState>(idle());

  readonly me = this._me.asReadonly();
  readonly isSignedIn = computed(() => this._me() !== undefined);
  readonly isAdmin = computed(() => this._me()?.role === 'admin');

  /** State of the most recent sign-in or sign-up. */
  readonly mutationState = this._mutationState.asReadonly();
  readonly signOutMutationState = this._signOutMutationState.asReadonly();

  /**
   * Asks the backend who is signed in. Runs once before the first render, see `provideAuth()`.
   * A backend that cannot be reached must not keep the app from starting, so a failure leaves
   * the user signed out.
   */
  async getMe(): Promise<void> {
    try {
      this._me.set(await firstValueFrom(this._authRepository.getMe()));
    } catch (error) {
      this._log.warn('Could not load the session, continuing signed out.', toFailure(error));
      this._me.set(undefined);
    }
  }

  async signIn(credentials: Credentials): Promise<Me | undefined> {
    this._mutationState.set(loading());
    try {
      const me = await firstValueFrom(this._authRepository.signIn(credentials));
      this._me.set(me);
      this._mutationState.set(success());
      return me;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** Creates the account and signs it in. */
  async signUp(registration: Registration): Promise<Me | undefined> {
    this._mutationState.set(loading());
    try {
      const me = await firstValueFrom(this._authRepository.signUp(registration));
      this._me.set(me);
      this._mutationState.set(success());
      return me;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async signOut(): Promise<boolean> {
    this._signOutMutationState.set(loading());
    try {
      await firstValueFrom(this._authRepository.signOut());
      this._me.set(undefined);
      this._signOutMutationState.set(success());
      return true;
    } catch (error) {
      this._signOutMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Forgets the user without a request, e.g. after the backend ended the session. */
  clearMe(): void {
    this._me.set(undefined);
  }

  /** Drops the failure of an earlier sign-in or sign-up. */
  resetMutations(): void {
    this._mutationState.set(idle());
  }
}
