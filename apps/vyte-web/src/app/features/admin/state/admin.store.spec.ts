import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { UsersRepository } from '@api/users/users.repository';
import { Failure } from '@core/failure/failure';
import { Observable, of, throwError } from 'rxjs';
import { AccountInvite, User, UserRole } from '../model/admin';
import { AdminStore } from './admin.store';

const user = (id: string, role: UserRole = 'user'): User => ({
  id,
  email: `${id}@example.com`,
  name: undefined,
  role,
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
});
const invite = (id: string, name: string): AccountInvite => ({
  id,
  name,
  token: `token-${id}`,
  expiresAt: new Date('2026-11-19T09:00:00.000Z'),
  createdAt: new Date('2026-11-12T09:00:00.000Z'),
});

/** One fake backend behind both repositories, so `failWith` hits every request. */
class FakeApi {
  users = [user('u1', 'admin'), user('u2')];
  invites = [invite('i1', 'Ada')];
  failWith: Error | undefined;

  readonly usersRepository = {
    getAll: () => this._respond(() => [...this.users]),
    setRole: (id: string, role: UserRole) => this._respond(() => ({ ...user(id), role })),
    delete: () => this._respond(() => undefined),
    revokeSessions: () => this._respond(() => undefined),
  };

  readonly accountInvitesRepository = {
    getAll: () => this._respond(() => [...this.invites]),
    create: (name: string) => this._respond(() => invite('i2', name)),
    delete: () => this._respond(() => undefined),
  };

  private _respond<T>(value: () => T): Observable<T> {
    return this.failWith ? throwError(() => this.failWith) : of(value());
  }
}

describe('AdminStore', () => {
  let api: FakeApi;
  let store: AdminStore;
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  beforeEach(async () => {
    api = new FakeApi();
    TestBed.configureTestingModule({
      providers: [
        { provide: UsersRepository, useValue: api.usersRepository },
        { provide: AccountInvitesRepository, useValue: api.accountInvitesRepository },
        AdminStore,
      ],
    });
    store = TestBed.inject(AdminStore);
    await settle();
  });

  it('loads the accounts and the open links', () => {
    expect(store.users().map((existing) => existing.id)).toEqual(['u1', 'u2']);
    expect(store.invites().map((existing) => existing.name)).toEqual(['Ada']);
    expect(store.invitesState().loadingState).toBe('success');
  });

  it('puts a new link at the top', async () => {
    const created = await store.createInvite('Grace');

    expect(created?.name).toBe('Grace');
    expect(store.invites().map((existing) => existing.name)).toEqual(['Grace', 'Ada']);
    expect(store.createMutationState().loadingState).toBe('success');
  });

  it('removes a revoked link', async () => {
    expect(await store.deleteInvite('i1')).toBe(true);
    expect(store.invites()).toEqual([]);
  });

  it('gives creating a link a failure of its own', async () => {
    api.failWith = new Failure('bad-request', 'Name missing');

    expect(await store.createInvite('')).toBeUndefined();
    expect(store.createMutationState().failure?.kind).toBe('bad-request');
    expect(store.inviteMutationState().loadingState).toBe('idle');
    expect(store.userMutationState().loadingState).toBe('idle');
  });

  it('changes the role of an account in the list', async () => {
    await store.setRole('u2', 'admin');

    expect(store.users().find((existing) => existing.id === 'u2')?.role).toBe('admin');
  });

  it('removes a deleted account and keeps the list when deleting fails', async () => {
    expect(await store.deleteUser('u2')).toBe(true);
    expect(store.users().map((existing) => existing.id)).toEqual(['u1']);

    api.failWith = new Failure('conflict', 'Own account');
    expect(await store.deleteUser('u1')).toBe(false);
    expect(store.userMutationState().failure?.kind).toBe('conflict');
    expect(store.users()).toHaveLength(1);
  });

  it('drops the failures of earlier writes', async () => {
    api.failWith = new Failure('network', 'Offline');
    await store.createInvite('Grace');
    await store.deleteInvite('i1');

    store.resetMutations();

    expect(store.createMutationState().loadingState).toBe('idle');
    expect(store.inviteMutationState().loadingState).toBe('idle');
  });
});
