import { inject, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { UsersRepository } from '@api/users/users.repository';
import { asyncState } from '@core/state/async-state';
import { prepend, replaceById, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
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
  private readonly _createMutation = mutation();
  private readonly _inviteMutation = mutation();
  private readonly _userMutation = mutation();

  readonly users = valueOr(this._users, []);
  readonly usersState = asyncState(this._users);

  readonly invites = valueOr(this._invites, []);
  readonly invitesState = asyncState(this._invites);

  /** State of the most recent new account link. */
  readonly createMutationState = this._createMutation.state;
  /** State of the most recent revoked account link. */
  readonly inviteMutationState = this._inviteMutation.state;
  /** State of the most recent role change, sign-out or deletion of an account. */
  readonly userMutationState = this._userMutation.state;

  reloadUsers(): void {
    this._users.reload();
  }

  reloadInvites(): void {
    this._invites.reload();
  }

  /** Drops failures of earlier writes, e.g. when the page opens again. */
  resetMutations(): void {
    this._createMutation.reset();
    this._inviteMutation.reset();
    this._userMutation.reset();
  }

  /** The new link goes to the top of the open links. */
  createInvite(name: string): Promise<AccountInvite | undefined> {
    return this._createMutation.run(this._accountInvitesRepository.create(name), (invite) =>
      patchResource(this._invites, prepend(invite)),
    );
  }

  deleteInvite(id: string): Promise<boolean> {
    return this._inviteMutation.succeeded(this._accountInvitesRepository.delete(id), () =>
      patchResource(this._invites, withoutId(id)),
    );
  }

  setRole(id: string, role: UserRole): Promise<User | undefined> {
    return this._userMutation.run(this._usersRepository.setRole(id, role), (user) =>
      patchResource(this._users, replaceById(user)),
    );
  }

  /** Signs the account out on every device. Changes nothing in the list. */
  revokeSessions(id: string): Promise<boolean> {
    return this._userMutation.succeeded(this._usersRepository.revokeSessions(id));
  }

  deleteUser(id: string): Promise<boolean> {
    return this._userMutation.succeeded(this._usersRepository.delete(id), () =>
      patchResource(this._users, withoutId(id)),
    );
  }
}
