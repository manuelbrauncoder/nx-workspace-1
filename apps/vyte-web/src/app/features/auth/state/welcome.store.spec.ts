import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { Failure } from '@core/failure/failure';
import { of, throwError } from 'rxjs';
import { WelcomeStore } from './welcome.store';

describe('WelcomeStore', () => {
  const getByToken = vi.fn();
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  function create(): WelcomeStore {
    TestBed.configureTestingModule({
      providers: [{ provide: AccountInvitesRepository, useValue: { getByToken } }, WelcomeStore],
    });
    return TestBed.inject(WelcomeStore);
  }

  beforeEach(() => getByToken.mockReset());

  it('loads whom the link is for', async () => {
    getByToken.mockReturnValue(of({ name: 'Ada' }));
    const store = create();

    store.select('tok');
    await settle();

    expect(getByToken).toHaveBeenCalledWith('tok');
    expect(store.invite()).toEqual({ name: 'Ada' });
    expect(store.inviteState().loadingState).toBe('success');
  });

  it('reports a link that is unknown, used or expired', async () => {
    getByToken.mockReturnValue(throwError(() => new Failure('not-found', 'Gone')));
    const store = create();

    store.select('tok');
    await settle();

    expect(store.invite()).toBeUndefined();
    expect(store.inviteState().failure?.kind).toBe('not-found');
  });
});
