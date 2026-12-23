import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '@core/config/app-config';
import { firstValueFrom } from 'rxjs';
import { GuestGroupDraft } from './guest-group';
import { GuestGroupDto } from './guest-group.dto';
import { GuestGroupsApi } from './guest-groups.api';

const GROUPS = 'https://api.example.com/events/e%2F1/guest-groups';
const DTO: GuestGroupDto = {
  id: 'gr/1',
  name: 'Familie',
  maxCompanions: 1,
  startTime: null,
  maxGuests: 20,
  token: 'token',
  createdAt: '2026-11-11T09:00:00.000Z',
  updatedAt: '2026-11-11T09:00:00.000Z',
};
const DRAFT: GuestGroupDraft = {
  name: ' Familie ',
  maxCompanions: 1,
  startTime: '18:30',
  maxGuests: null,
};
const BODY = { name: 'Familie', maxCompanions: 1, startTime: '18:30', maxGuests: null };

describe('GuestGroupsApi', () => {
  let api: GuestGroupsApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.com' } },
      ],
    });
    api = TestBed.inject(GuestGroupsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('loads the groups of an event and maps them', async () => {
    const groups = firstValueFrom(api.getAll('e/1'));
    const request = backend.expectOne(GROUPS);
    request.flush({ groups: [DTO] });

    expect(request.request.method).toBe('GET');
    expect(await groups).toEqual([
      { ...DTO, createdAt: new Date(DTO.createdAt), updatedAt: new Date(DTO.updatedAt) },
    ]);
  });

  it('creates a group', async () => {
    const group = firstValueFrom(api.create('e/1', DRAFT));
    const request = backend.expectOne(GROUPS);
    request.flush({ group: DTO });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(BODY);
    expect((await group).id).toBe('gr/1');
  });

  it('updates a group with PATCH and encodes its id', async () => {
    const group = firstValueFrom(api.update('e/1', 'gr/1', DRAFT));
    const request = backend.expectOne(`${GROUPS}/gr%2F1`);
    request.flush({ group: DTO });

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(BODY);
    expect((await group).name).toBe('Familie');
  });

  it('deletes a group', async () => {
    const deleted = firstValueFrom(api.delete('e/1', 'gr/1'), { defaultValue: undefined });
    const request = backend.expectOne(`${GROUPS}/gr%2F1`);
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(request.request.method).toBe('DELETE');
    await deleted;
  });

  it('renews the link', async () => {
    const group = firstValueFrom(api.renewToken('e/1', 'gr/1'));
    const request = backend.expectOne(`${GROUPS}/gr%2F1/token`);
    request.flush({ group: { ...DTO, token: 'new' } });

    expect(request.request.method).toBe('POST');
    expect((await group).token).toBe('new');
  });

  it('turns the link off', async () => {
    const group = firstValueFrom(api.deleteToken('e/1', 'gr/1'));
    const request = backend.expectOne(`${GROUPS}/gr%2F1/token`);
    request.flush({ group: { ...DTO, token: null } });

    expect(request.request.method).toBe('DELETE');
    expect((await group).token).toBeNull();
  });
});
