import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { UsersRepository } from '@api/users/users.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { AccountInvite, User, UserRole } from '../model/admin';

/**
 * State of the admin area: the accounts and the open account links. Provided in the feature
 * routes, so it lives as long as the feature.
 */
@Service({ autoProvided: false })
export class AdminStore {
  private readonly _usersRepository = inject(UsersRepository);
  private readonly _accountInvitesRepository = inject(AccountInvitesRepository);

  private readonly _users = rxResource({
    stream: () => this._usersRepository.getAll(),
    defaultValue: [] as User[],
  });
  private readonly _invites = rxResource({
    stream: () => this._accountInvitesRepository.getAll(),
    defaultValue: [] as AccountInvite[],
  });

  // Each part of the page shows its own failure: the form, the links and the accounts.
  private readonly _createMutationState = signal<AsyncState>(idle());
  private readonly _inviteMutationState = signal<AsyncState>(idle());
  private readonly _userMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly users = computed(() => (this._users.hasValue() ? this._users.value() : []));
  readonly usersState = asyncState(this._users);

  readonly invites = computed(() => (this._invites.hasValue() ? this._invites.value() : []));
  readonly invitesState = asyncState(this._invites);

  /** State of the most recent new account link. */
  readonly createMutationState = this._createMutationState.asReadonly();
  /** State of the most recent revoked account link. */
  readonly inviteMutationState = this._inviteMutationState.asReadonly();
  /** State of the most recent role change, sign-out or deletion of an account. */
  readonly userMutationState = this._userMutationState.asReadonly();

  reloadUsers(): void {
    this._users.reload();
  }

  reloadInvites(): void {
    this._invites.reload();
  }

  /** Drops failures of earlier writes, e.g. when the page opens again. */
  resetMutations(): void {
    this._createMutationState.set(idle());
    this._inviteMutationState.set(idle());
    this._userMutationState.set(idle());
  }

  /** The new link goes to the top of the open links. */
  async createInvite(name: string): Promise<AccountInvite | undefined> {
    this._createMutationState.set(loading());
    try {
      const invite = await firstValueFrom(this._accountInvitesRepository.create(name));
      this._invites.update((invites) => [invite, ...invites]);
      this._createMutationState.set(success());
      return invite;
    } catch (error) {
      this._createMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async deleteInvite(id: string): Promise<boolean> {
    this._inviteMutationState.set(loading());
    try {
      await firstValueFrom(this._accountInvitesRepository.delete(id));
      this._invites.update((invites) => invites.filter((existing) => existing.id !== id));
      this._inviteMutationState.set(success());
      return true;
    } catch (error) {
      this._inviteMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  async setRole(id: string, role: UserRole): Promise<User | undefined> {
    this._userMutationState.set(loading());
    try {
      const user = await firstValueFrom(this._usersRepository.setRole(id, role));
      this._users.update((users) =>
        users.map((existing) => (existing.id === id ? user : existing)),
      );
      this._userMutationState.set(success());
      return user;
    } catch (error) {
      this._userMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** Signs the account out on every device. Changes nothing in the list. */
  async revokeSessions(id: string): Promise<boolean> {
    this._userMutationState.set(loading());
    try {
      await firstValueFrom(this._usersRepository.revokeSessions(id));
      this._userMutationState.set(success());
      return true;
    } catch (error) {
      this._userMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  async deleteUser(id: string): Promise<boolean> {
    this._userMutationState.set(loading());
    try {
      await firstValueFrom(this._usersRepository.delete(id));
      this._users.update((users) => users.filter((existing) => existing.id !== id));
      this._userMutationState.set(success());
      return true;
    } catch (error) {
      this._userMutationState.set(failed(toFailure(error)));
      return false;
    }
  }
}
