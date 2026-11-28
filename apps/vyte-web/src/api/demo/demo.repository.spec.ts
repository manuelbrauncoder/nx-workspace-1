import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '@core/config/app-config';
import { firstValueFrom } from 'rxjs';
import { DemoRepository } from './demo.repository';

const API = 'https://api.example.com';
const USER = {
  id: 'u1',
  email: 'demo-1@demo.invalid',
  name: 'Demo',
  role: 'user',
  createdAt: '2026-11-28T09:00:00.000Z',
};
const DEMO = { expiresAt: '2026-12-01T09:00:00.000Z' };

describe('DemoRepository', () => {
  let repository: DemoRepository;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: API } },
      ],
    });
    repository = TestBed.inject(DemoRepository);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('starts a demo and maps the account and its time of deletion', async () => {
    const started = firstValueFrom(repository.start());
    const request = backend.expectOne(`${API}/demo`);
    request.flush({ user: USER, demo: DEMO }, { status: 201, statusText: 'Created' });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    const { me, demo } = await started;
    expect(me.id).toBe('u1');
    expect(me.createdAt).toEqual(new Date(USER.createdAt));
    expect(demo.expiresAt).toEqual(new Date(DEMO.expiresAt));
  });

  it('loads the demo of the signed-in account', async () => {
    const demo = firstValueFrom(repository.get());
    const request = backend.expectOne(`${API}/demo`);
    request.flush({ demo: DEMO });

    expect(request.request.method).toBe('GET');
    expect(await demo).toEqual({ expiresAt: new Date(DEMO.expiresAt) });
  });

  it('gives undefined for a regular account', async () => {
    const demo = firstValueFrom(repository.get());
    backend.expectOne(`${API}/demo`).flush({ demo: null });

    expect(await demo).toBeUndefined();
  });

  it('ends the demo', async () => {
    const ended = firstValueFrom(repository.end());
    const request = backend.expectOne(`${API}/demo`);
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(request.request.method).toBe('DELETE');
    await ended;
  });
});
