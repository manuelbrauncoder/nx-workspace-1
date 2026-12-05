import { computed, inject, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { UsersRepository } from '@api/users/users.repository';
import { asyncState } from '@core/state/async-state';
import { replaceById, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { User, UserRole } from '../model/admin';

/**
 * State of the admin area. Provided in the feature routes, so it lives as long as the feature.
 * The users load when the area opens. The messages live in `InboxStore`.
 */
@Service({ autoProvided: false })
export class AdminStore {
  private readonly _usersRepository = inject(UsersRepository);

  private readonly _users = rxResource({
    stream: () => this._usersRepository.getAll(),
    defaultValue: [] as User[],
  });

  private readonly _userMutation = mutation();

  readonly users = valueOr(this._users, []);
  readonly usersState = asyncState(this._users);
  readonly adminCount = computed(() => this.users().filter((user) => user.role === 'admin').length);

  /** State of the most recent role change, sign-out or deletion of a user. */
  readonly userMutationState = this._userMutation.state;

  reloadUsers(): void {
    this._users.reload();
  }

  /** Drops the failure of an earlier write, e.g. when a page opens again. */
  resetMutations(): void {
    this._userMutation.reset();
  }

  setRole(id: string, role: UserRole): Promise<User | undefined> {
    return this._userMutation.run(this._usersRepository.setRole(id, role), (user) =>
      patchResource(this._users, replaceById(user)),
    );
  }

  /** Signs the user out on every device. Changes nothing in the list. */
  revokeSessions(id: string): Promise<boolean> {
    return this._userMutation.succeeded(this._usersRepository.revokeSessions(id));
  }

  deleteUser(id: string): Promise<boolean> {
    return this._userMutation.succeeded(this._usersRepository.delete(id), () =>
      patchResource(this._users, withoutId(id)),
    );
  }
}
