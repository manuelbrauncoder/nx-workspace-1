import { TestBed } from '@angular/core/testing';
import { AccountInvitesRepository } from '@api/account-invites/account-invites.repository';
import { AuthRepository } from '@api/auth/auth.repository';
import { DemoRepository } from '@api/demo/demo.repository';
import { firstValueFrom, of } from 'rxjs';
import { AuthUseCase } from './auth.usecase';
import { Me } from './me';

const ME: Me = {
  id: '1',
  email: 'ada@example.com',
  name: 'Ada',
  role: 'user',
  createdAt: new Date('2026-01-12T09:00:00.000Z'),
};
const CREDENTIALS = { email: 'ada@example.com', password: 'geheim12' };

describe('AuthUseCase', () => {
  const repository = {
    getMe: vi.fn(() => of(ME)),
    signIn: vi.fn(() => of(ME)),
    signOut: vi.fn(() => of(undefined)),
  };
  const accountInvites = {
    getByToken: vi.fn(() => of({ name: 'Ada' })),
    accept: vi.fn(() => of(ME)),
  };
  const DEMO = { expiresAt: new Date('2026-12-01T09:00:00.000Z') };
  const demo = {
    start: vi.fn(() => of({ me: ME, demo: DEMO })),
    get: vi.fn(() => of(DEMO)),
    end: vi.fn(() => of(undefined)),
  };
  let useCase: AuthUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthRepository, useValue: repository },
        { provide: AccountInvitesRepository, useValue: accountInvites },
        { provide: DemoRepository, useValue: demo },
      ],
    });
    useCase = TestBed.inject(AuthUseCase);
  });

  it('loads the signed-in user from the repository', async () => {
    expect(await firstValueFrom(useCase.getMe())).toBe(ME);
  });

  it('passes signing in and out on to the repository', async () => {
    await firstValueFrom(useCase.signIn(CREDENTIALS));
    await firstValueFrom(useCase.signOut());

    expect(repository.signIn).toHaveBeenCalledWith(CREDENTIALS);
    expect(repository.signOut).toHaveBeenCalledOnce();
  });

  it('passes an account link on to its repository', async () => {
    const registration = { ...CREDENTIALS, name: 'Ada' };

    expect(await firstValueFrom(useCase.getAccountInvite('tok'))).toEqual({ name: 'Ada' });
    expect(await firstValueFrom(useCase.acceptAccountInvite('tok', registration))).toBe(ME);
    expect(accountInvites.getByToken).toHaveBeenCalledWith('tok');
    expect(accountInvites.accept).toHaveBeenCalledWith('tok', registration);
  });

  it('passes the demo on to its repository', async () => {
    expect(await firstValueFrom(useCase.startDemo())).toEqual({ me: ME, demo: DEMO });
    expect(await firstValueFrom(useCase.getDemo())).toBe(DEMO);
    expect(demo.start).toHaveBeenCalledOnce();
    expect(demo.get).toHaveBeenCalledOnce();
    await firstValueFrom(useCase.endDemo());
    expect(demo.end).toHaveBeenCalledOnce();
  });
});
