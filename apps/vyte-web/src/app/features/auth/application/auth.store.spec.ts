import { TestBed } from '@angular/core/testing';
import { Failure } from '@core/failure/failure';
import { AppLog } from '@core/log/app-log';
import { Observable, of, throwError } from 'rxjs';
import { AuthUseCase } from '../domain/auth.usecase';
import { Demo, DemoStart, Me } from '../domain/me';
import { AuthStore } from './auth.store';

const ME: Me = {
  id: '1',
  email: 'ada@example.com',
  name: 'Ada',
  role: 'user',
  createdAt: new Date('2026-01-12T09:00:00.000Z'),
};
const CREDENTIALS = { email: 'ada@example.com', password: 'geheim12' };
const DEMO: Demo = { expiresAt: new Date('2026-12-01T09:00:00.000Z') };

class FakeAuthUseCase {
  current: Me | undefined = ME;
  demo: Demo | undefined;
  failWith: Error | undefined;
  demoFailWith: Error | undefined;
  getDemoCalls = 0;
  ended = 0;
  signedOut = 0;

  private _respond<T>(value: T): Observable<T> {
    return this.failWith ? throwError(() => this.failWith) : of(value);
  }

  getMe(): Observable<Me | undefined> {
    return this._respond(this.current);
  }

  signIn(): Observable<Me> {
    return this._respond(ME);
  }

  signOut(): Observable<void> {
    this.signedOut++;
    return this._respond(undefined);
  }

  endDemo(): Observable<void> {
    this.ended++;
    return this._respond(undefined);
  }

  acceptAccountInvite(): Observable<Me> {
    return this._respond(ME);
  }

  startDemo(): Observable<DemoStart> {
    return this._respond({ me: ME, demo: DEMO });
  }

  getDemo(): Observable<Demo | undefined> {
    this.getDemoCalls++;
    return this.demoFailWith ? throwError(() => this.demoFailWith) : of(this.demo);
  }
}

describe('AuthStore', () => {
  let useCase: FakeAuthUseCase;
  let store: AuthStore;
  const log = { warn: vi.fn() };

  beforeEach(() => {
    log.warn.mockReset();
    useCase = new FakeAuthUseCase();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthUseCase, useValue: useCase },
        { provide: AppLog, useValue: log },
      ],
    });
    store = TestBed.inject(AuthStore);
  });

  it('starts signed out', () => {
    expect(store.me()).toBeUndefined();
    expect(store.isSignedIn()).toBe(false);
    expect(store.isAdmin()).toBe(false);
  });

  it('loads the signed-in user', async () => {
    await store.getMe();

    expect(store.me()).toBe(ME);
    expect(store.isSignedIn()).toBe(true);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('stays signed out without a warning when nobody is signed in', async () => {
    useCase.current = undefined;

    await store.getMe();

    expect(store.isSignedIn()).toBe(false);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('stays signed out and logs when the session cannot be loaded', async () => {
    const failure = new Failure('network', 'The server cannot be reached.');
    useCase.failWith = failure;

    await store.getMe();

    expect(store.isSignedIn()).toBe(false);
    expect(log.warn).toHaveBeenCalledWith(expect.any(String), failure);
  });

  it('recognizes an admin', async () => {
    useCase.current = { ...ME, role: 'admin' };

    await store.getMe();

    expect(store.isAdmin()).toBe(true);
  });

  it('signs in', async () => {
    expect(await store.signIn(CREDENTIALS)).toBe(ME);

    expect(store.me()).toBe(ME);
    expect(store.mutationState().loadingState).toBe('success');
  });

  it('reports a failed sign-in and stays signed out', async () => {
    const failure = new Failure('unauthorized', 'Invalid credentials');
    useCase.failWith = failure;

    expect(await store.signIn(CREDENTIALS)).toBeUndefined();

    expect(store.isSignedIn()).toBe(false);
    expect(store.mutationState()).toEqual({ loadingState: 'failure', failure });
  });

  it('drops the failure of an earlier attempt', async () => {
    useCase.failWith = new Failure('unauthorized', 'Invalid credentials');
    await store.signIn(CREDENTIALS);

    store.resetMutation();

    expect(store.mutationState().loadingState).toBe('idle');
  });

  it('signs out', async () => {
    await store.getMe();

    expect(await store.signOut()).toBe(true);
    expect(store.isSignedIn()).toBe(false);
  });

  it('stays signed in when signing out fails, without touching the form state', async () => {
    await store.getMe();
    useCase.failWith = new Failure('network', 'The server cannot be reached.');

    expect(await store.signOut()).toBe(false);

    expect(store.isSignedIn()).toBe(true);
    expect(store.signOutState().loadingState).toBe('failure');
    expect(store.mutationState().loadingState).toBe('idle');
  });

  it('forgets the user without a request', async () => {
    await store.getMe();

    store.clearMe();

    expect(store.isSignedIn()).toBe(false);
  });

  it('is signed in after creating the account of a link', async () => {
    const me = await store.acceptAccountInvite('tok', { ...CREDENTIALS, name: 'Ada' });

    expect(me).toBe(ME);
    expect(store.me()).toBe(ME);
    expect(store.mutationState().loadingState).toBe('success');
  });

  it('stays signed out when the account of a link cannot be created', async () => {
    useCase.failWith = new Failure('conflict', 'Email taken');

    expect(await store.acceptAccountInvite('tok', { ...CREDENTIALS, name: '' })).toBeUndefined();
    expect(store.isSignedIn()).toBe(false);
    expect(store.mutationState().failure?.kind).toBe('conflict');
  });

  describe('demo', () => {
    it('is no demo for a regular account', async () => {
      await store.getMe();

      expect(store.isDemo()).toBe(false);
      expect(store.demo()).toBeUndefined();
    });

    it('loads the demo together with the user', async () => {
      useCase.demo = DEMO;

      await store.getMe();

      expect(store.me()).toBe(ME);
      expect(store.demo()).toBe(DEMO);
      expect(store.isDemo()).toBe(true);
    });

    it('asks for no demo while nobody is signed in', async () => {
      useCase.current = undefined;

      await store.getMe();

      expect(useCase.getDemoCalls).toBe(0);
      expect(store.isDemo()).toBe(false);
    });

    it('stays signed in and logs when the demo cannot be loaded', async () => {
      const failure = new Failure('server', 'Internal error');
      useCase.demoFailWith = failure;

      await store.getMe();

      expect(store.isSignedIn()).toBe(true);
      expect(store.isDemo()).toBe(false);
      expect(log.warn).toHaveBeenCalledWith(expect.any(String), failure);
    });

    it('starts a demo and is signed in with it', async () => {
      expect(await store.startDemo()).toBe(ME);

      expect(store.me()).toBe(ME);
      expect(store.demo()).toBe(DEMO);
      expect(store.demoState().loadingState).toBe('success');
      expect(store.mutationState().loadingState).toBe('idle');
    });

    it('reports a failed start in its own state and stays signed out', async () => {
      const failure = new Failure('conflict', 'All demo accounts are taken');
      useCase.failWith = failure;

      expect(await store.startDemo()).toBeUndefined();

      expect(store.isSignedIn()).toBe(false);
      expect(store.demoState()).toEqual({ loadingState: 'failure', failure });
      expect(store.mutationState().loadingState).toBe('idle');
    });

    it('drops the failure of an earlier start', async () => {
      useCase.failWith = new Failure('conflict', 'All demo accounts are taken');
      await store.startDemo();

      store.resetMutation();

      expect(store.demoState().loadingState).toBe('idle');
    });

    it('ends the demo instead of only signing out', async () => {
      await store.startDemo();

      expect(await store.signOut()).toBe(true);

      expect(useCase.ended).toBe(1);
      expect(useCase.signedOut).toBe(0);
      expect(store.isSignedIn()).toBe(false);
    });

    it('signs a regular account out without ending anything', async () => {
      await store.getMe();
      await store.signOut();

      expect(useCase.signedOut).toBe(1);
      expect(useCase.ended).toBe(0);
    });

    it('forgets the demo on sign-out, on clearing and on signing in', async () => {
      await store.startDemo();
      await store.signOut();
      expect(store.isDemo()).toBe(false);

      await store.startDemo();
      store.clearMe();
      expect(store.isDemo()).toBe(false);

      await store.startDemo();
      await store.signIn(CREDENTIALS);
      expect(store.isDemo()).toBe(false);
    });
  });
});
