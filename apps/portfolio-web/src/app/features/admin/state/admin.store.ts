import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { UsersApi } from '@api/users/users.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { User, UserRole } from '../model/admin';

/**
 * State of the admin area. Provided in the feature routes, so it lives as long as the feature.
 * The users load when the area opens. The messages live in `InboxStore`.
 */
@Service({ autoProvided: false })
export class AdminStore {
  private readonly _usersApi = inject(UsersApi);

  private readonly _users = rxResource({
    stream: () => this._usersApi.getAll(),
    defaultValue: [] as User[],
  });

  private readonly _userMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly users = computed(() => (this._users.hasValue() ? this._users.value() : []));
  readonly usersState = asyncState(this._users);
  readonly adminCount = computed(() => this.users().filter((user) => user.role === 'admin').length);

  /** State of the most recent role change, sign-out or deletion of a user. */
  readonly userMutationState = this._userMutationState.asReadonly();

  reload(): void {
    this._users.reload();
  }

  /** Drops the failure of an earlier write, e.g. when a page opens again. */
  resetMutations(): void {
    this._userMutationState.set(idle());
  }

  async setRole(id: string, role: UserRole): Promise<User | undefined> {
    this._userMutationState.set(loading());
    try {
      const user = await firstValueFrom(this._usersApi.setRole(id, role));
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

  /** Signs the user out on every device. Changes nothing in the list. */
  async revokeSessions(id: string): Promise<boolean> {
    this._userMutationState.set(loading());
    try {
      await firstValueFrom(this._usersApi.revokeSessions(id));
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
      await firstValueFrom(this._usersApi.delete(id));
      this._users.update((users) => users.filter((existing) => existing.id !== id));
      this._userMutationState.set(success());
      return true;
    } catch (error) {
      this._userMutationState.set(failed(toFailure(error)));
      return false;
    }
  }
}
