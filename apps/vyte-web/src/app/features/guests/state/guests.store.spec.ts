import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EventsApi } from '@api/events/events.api';
import { GuestGroupsApi } from '@api/guest-groups/guest-groups.api';
import { GuestsApi } from '@api/guests/guests.api';
import { Failure } from '@core/failure/failure';
import { Observable, of, throwError } from 'rxjs';
import {
  Guest,
  GuestDraft,
  GuestGroup,
  GuestGroupDraft,
  GuestsBulk,
  HostAnswer,
  VyteEvent,
} from '../model/guest';
import { GuestsStore } from './guests.store';

const guest = (id: string, name: string, overrides: Partial<Guest> = {}): Guest => ({
  id,
  name,
  note: null,
  maxCompanions: 0,
  token: `token-${id}`,
  photoToken: `photo-${id}`,
  groupId: null,
  response: 'pending',
  companions: 0,
  childCompanions: 0,
  companionsReduced: false,
  message: null,
  answeredBy: null,
  respondedAt: null,
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
  updatedAt: new Date('2026-11-01T09:00:00.000Z'),
  ...overrides,
});

const group = (id: string, name: string, overrides: Partial<GuestGroup> = {}): GuestGroup => ({
  id,
  name,
  maxCompanions: 0,
  startTime: null,
  maxGuests: null,
  token: `token-${id}`,
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
  updatedAt: new Date('2026-11-01T09:00:00.000Z'),
  ...overrides,
});

/** Stands in for `GuestGroupsApi`. Whether it fails is up to the test, apart from the guests. */
class FakeGroupsApi {
  groups = [group('gr1', 'Familie'), group('gr2', 'Freunde')];
  failWith: Error | undefined;
  calls: unknown[][] = [];

  private _respond<T>(name: string, args: unknown[], value: () => T): Observable<T> {
    this.calls.push([name, ...args]);
    return this.failWith ? throwError(() => this.failWith) : of(value());
  }

  getAll = (eventId: string) => this._respond('getAll', [eventId], () => [...this.groups]);
  create = (eventId: string, draft: GuestGroupDraft) =>
    this._respond('create', [eventId, draft], () => group('gr3', draft.name));
  update = (eventId: string, id: string, draft: GuestGroupDraft) =>
    this._respond('update', [eventId, id, draft], () => group(id, draft.name));
  delete = (eventId: string, id: string) => this._respond('delete', [eventId, id], () => undefined);
  renewToken = (eventId: string, id: string) =>
    this._respond('renewToken', [eventId, id], () => group(id, 'Familie', { token: 'renewed' }));
  deleteToken = (eventId: string, id: string) =>
    this._respond('deleteToken', [eventId, id], () => group(id, 'Familie', { token: null }));
}

/** Stands in for `GuestsApi` and `EventsApi`, their method names do not overlap. */
class FakeGuestsApi {
  event = { id: 'e1', title: 'Sommerfest', past: false } as VyteEvent;
  guests = [
    guest('g1', 'Ada', { maxCompanions: 2 }),
    guest('g2', 'Ben', { response: 'accepted', companions: 1, maxCompanions: 1 }),
    guest('g3', 'Cleo', { response: 'declined' }),
  ];
  failWith: Error | undefined;
  calls: unknown[][] = [];

  private _respond<T>(name: string, args: unknown[], value: () => T): Observable<T> {
    this.calls.push([name, ...args]);
    return this.failWith ? throwError(() => this.failWith) : of(value());
  }

  getById = (eventId: string) => this._respond('getById', [eventId], () => this.event);
  getAll = (eventId: string) => this._respond('getAll', [eventId], () => [...this.guests]);
  create = (eventId: string, draft: GuestDraft) =>
    this._respond('create', [eventId, draft], () => guest('g4', draft.name));
  createBulk = (eventId: string, bulk: GuestsBulk) =>
    this._respond('createBulk', [eventId, bulk], () =>
      bulk.names.map((name, index) => guest(`n${index}`, name)),
    );
  update = (eventId: string, id: string, draft: GuestDraft) =>
    this._respond('update', [eventId, id, draft], () => guest(id, draft.name));
  setResponse = (eventId: string, id: string, answer: HostAnswer) =>
    this._respond('setResponse', [eventId, id, answer], () =>
      guest(id, 'Ada', { response: answer.response, companions: answer.companions }),
    );
  renewToken = (eventId: string, id: string) =>
    this._respond('renewToken', [eventId, id], () => guest(id, 'Ada', { token: 'renewed' }));
  renewPhotoToken = (eventId: string, id: string) =>
    this._respond('renewPhotoToken', [eventId, id], () =>
      guest(id, 'Ada', { photoToken: 'renewed-photo' }),
    );
  delete = (eventId: string, id: string) => this._respond('delete', [eventId, id], () => undefined);
  exportUrl = (eventId: string, language: string) => `export/${eventId}?lang=${language}`;
}

describe('GuestsStore', () => {
  let api: FakeGuestsApi;
  let groupsApi: FakeGroupsApi;
  let store: GuestsStore;
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  beforeEach(async () => {
    api = new FakeGuestsApi();
    groupsApi = new FakeGroupsApi();
    TestBed.configureTestingModule({
      providers: [
        { provide: GuestsApi, useValue: api },
        { provide: EventsApi, useValue: api },
        { provide: GuestGroupsApi, useValue: groupsApi },
        GuestsStore,
      ],
    });
    store = TestBed.inject(GuestsStore);
    store.select('e1');
    await settle();
  });

  const names = () => store.guests().map((existing) => existing.name);

  it('loads nothing before an event is selected', async () => {
    TestBed.resetTestingModule();
    const fresh = new FakeGuestsApi();
    TestBed.configureTestingModule({
      providers: [
        { provide: GuestsApi, useValue: fresh },
        { provide: EventsApi, useValue: fresh },
        { provide: GuestGroupsApi, useValue: new FakeGroupsApi() },
        GuestsStore,
      ],
    });
    const idle = TestBed.inject(GuestsStore);
    await settle();

    expect(idle.event()).toBeUndefined();
    expect(idle.guests()).toEqual([]);
    expect(fresh.calls).toEqual([]);
    expect(idle.exportUrl('de')).toBeUndefined();
  });

  it('loads the event and its guests', () => {
    expect(store.event()?.title).toBe('Sommerfest');
    expect(names()).toEqual(['Ada', 'Ben', 'Cleo']);
    expect(store.eventState().loadingState).toBe('success');
    expect(store.guestsState().loadingState).toBe('success');
  });

  it('counts from the list', () => {
    expect(store.counts()).toEqual({
      invited: 3,
      coming: 2,
      comingChildren: 0,
      declined: 1,
      pending: 1,
      atMost: 6,
    });
  });

  it('exposes a failed load as a state and no value', async () => {
    api.failWith = new Failure('not-found', 'Event not found');
    store.select('e2');
    await settle();

    expect(store.eventState().failure?.kind).toBe('not-found');
    expect(store.guestsState().failure?.kind).toBe('not-found');
    expect(store.event()).toBeUndefined();
    expect(store.guests()).toEqual([]);
  });

  it('loads again when a page opens for the same event', async () => {
    api.guests = [guest('g9', 'Zoe')];
    api.event = { ...api.event, title: 'Winterfest' };

    store.select('e1');
    await settle();

    expect(names()).toEqual(['Zoe']);
    expect(store.event()?.title).toBe('Winterfest');
  });

  it('reloads the event and the guests', async () => {
    api.guests = [guest('g9', 'Zoe')];

    store.reload();
    await settle();

    expect(names()).toEqual(['Zoe']);
  });

  it('adds a new guest and follows the counts', async () => {
    const created = await store.create({ name: 'Dan', note: '', maxCompanions: 0, groupId: null });

    expect(created?.name).toBe('Dan');
    expect(names()).toEqual(['Ada', 'Ben', 'Cleo', 'Dan']);
    expect(store.counts().invited).toBe(4);
    expect(store.mutationState().loadingState).toBe('success');
  });

  it('adds a pasted list', async () => {
    const added = await store.createBulk({
      names: ['Dan', 'Eva'],
      maxCompanions: 1,
      groupId: null,
    });

    expect(added).toHaveLength(2);
    expect(names()).toEqual(['Ada', 'Ben', 'Cleo', 'Dan', 'Eva']);
    expect(api.calls.at(-1)).toEqual([
      'createBulk',
      'e1',
      { names: ['Dan', 'Eva'], maxCompanions: 1, groupId: null },
    ]);
  });

  it('replaces an edited guest in place', async () => {
    await store.update('g2', { name: 'Benedikt', note: '', maxCompanions: 1, groupId: null });

    expect(names()).toEqual(['Ada', 'Benedikt', 'Cleo']);
  });

  it('replaces a guest whose answer a host entered, and counts it', async () => {
    await store.setResponse('g1', { response: 'accepted', companions: 2, childCompanions: 0 });

    const ada = store.guests().find((existing) => existing.id === 'g1');
    expect(ada?.response).toBe('accepted');
    expect(store.counts()).toMatchObject({ coming: 5, pending: 0 });
  });

  it('replaces a guest with a new link', async () => {
    await store.renewToken('g1');

    expect(store.guests()[0]?.token).toBe('renewed');
  });

  it('replaces a guest with a new photo link and keeps the link to the answer', async () => {
    const before = store.guests()[0]!.token;

    const renewed = await store.renewPhotoToken('g1');

    expect(renewed?.photoToken).toBe('renewed-photo');
    expect(store.guests()[0]?.photoToken).toBe('renewed-photo');
    expect(store.guests()[0]?.token).toBe(before);
    expect(names()).toEqual(['Ada', 'Ben', 'Cleo']);
  });

  it('removes a guest', async () => {
    expect(await store.delete('g2')).toBe(true);

    expect(names()).toEqual(['Ada', 'Cleo']);
    expect(store.counts().invited).toBe(2);
  });

  it('keeps the list and records the failure when a write fails', async () => {
    api.failWith = new Failure('conflict', 'Event is over');

    expect(
      await store.create({ name: 'Dan', note: '', maxCompanions: 0, groupId: null }),
    ).toBeUndefined();
    expect(
      await store.createBulk({ names: ['Dan'], maxCompanions: 0, groupId: null }),
    ).toBeUndefined();
    expect(
      await store.update('g1', { name: 'X', note: '', maxCompanions: 0, groupId: null }),
    ).toBeUndefined();
    expect(
      await store.setResponse('g1', { response: 'declined', companions: 0, childCompanions: 0 }),
    ).toBeUndefined();
    expect(await store.renewToken('g1')).toBeUndefined();
    expect(await store.renewPhotoToken('g1')).toBeUndefined();
    expect(await store.delete('g1')).toBe(false);

    expect(store.mutationState().failure?.kind).toBe('conflict');
    expect(names()).toEqual(['Ada', 'Ben', 'Cleo']);
    expect(store.guestsState().loadingState).toBe('success');
  });

  it('drops the failure of a write on request and when another event is selected', async () => {
    api.failWith = new Failure('network', 'Offline');
    await store.delete('g1');
    expect(store.mutationState().loadingState).toBe('failure');

    store.resetMutations();
    expect(store.mutationState().loadingState).toBe('idle');

    await store.delete('g1');
    api.failWith = undefined;
    store.select('e2');
    expect(store.mutationState().loadingState).toBe('idle');
  });

  it('gives the address of the export in a language', () => {
    expect(store.exportUrl('en')).toBe('export/e1?lang=en');
  });

  describe('groups', () => {
    const DRAFT: GuestGroupDraft = {
      name: 'Kollegium',
      maxCompanions: 1,
      startTime: '18:30',
      maxGuests: 20,
    };
    const groupNames = () => store.groups().map((existing) => existing.name);

    it('loads them with the event', () => {
      expect(groupNames()).toEqual(['Familie', 'Freunde']);
      expect(store.groupsState().loadingState).toBe('success');
    });

    it('keeps the guests when only the groups fail to load, and reloads both', async () => {
      groupsApi.failWith = new Failure('server', 'Down');
      store.reload();
      await settle();

      expect(store.groups()).toEqual([]);
      expect(store.groupsState().failure?.kind).toBe('server');
      expect(names()).toEqual(['Ada', 'Ben', 'Cleo']);

      groupsApi.failWith = undefined;
      store.reload();
      await settle();
      expect(groupNames()).toEqual(['Familie', 'Freunde']);
    });

    it('adds a new group', async () => {
      expect((await store.createGroup(DRAFT))?.id).toBe('gr3');

      expect(groupsApi.calls.at(-1)).toEqual(['create', 'e1', DRAFT]);
      expect(groupNames()).toEqual(['Familie', 'Freunde', 'Kollegium']);
      expect(store.groupMutationState().loadingState).toBe('success');
      expect(store.mutationState().loadingState).toBe('idle');
    });

    it('replaces an edited group in place', async () => {
      await store.updateGroup('gr1', DRAFT);

      expect(groupNames()).toEqual(['Kollegium', 'Freunde']);
    });

    it('replaces a group with a new link and with a link turned off', async () => {
      await store.renewGroupToken('gr1');
      expect(store.groups()[0]?.token).toBe('renewed');

      await store.deleteGroupToken('gr1');
      expect(store.groups()[0]?.token).toBeNull();
    });

    it('deletes a group and leaves its guests on the list without one', async () => {
      api.guests = [
        guest('g1', 'Ada', { groupId: 'gr1', response: 'accepted' }),
        guest('g2', 'Ben', { groupId: 'gr2' }),
      ];
      store.reload();
      await settle();

      expect(await store.deleteGroup('gr1')).toBe(true);

      expect(groupNames()).toEqual(['Freunde']);
      expect(store.guests().map(({ groupId }) => groupId)).toEqual([null, 'gr2']);
      expect(store.guests()[0]?.response).toBe('accepted');
    });

    it('keeps the groups and records the failure when a write fails', async () => {
      groupsApi.failWith = new Failure('conflict', 'Event is over');

      expect(await store.createGroup(DRAFT)).toBeUndefined();
      expect(await store.updateGroup('gr1', DRAFT)).toBeUndefined();
      expect(await store.renewGroupToken('gr1')).toBeUndefined();
      expect(await store.deleteGroupToken('gr1')).toBeUndefined();
      expect(await store.deleteGroup('gr1')).toBe(false);

      expect(store.groupMutationState().failure?.kind).toBe('conflict');
      expect(groupNames()).toEqual(['Familie', 'Freunde']);

      store.resetMutations();
      expect(store.groupMutationState().loadingState).toBe('idle');
    });
  });
});
