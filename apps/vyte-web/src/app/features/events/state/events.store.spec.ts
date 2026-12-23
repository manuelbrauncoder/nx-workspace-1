import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EventsApi } from '@api/events/events.api';
import { Failure } from '@core/failure/failure';
import { AuthStore } from '@features/auth/public-api';
import { Observable, of, throwError } from 'rxjs';
import { EventDraft, EventImage, VyteEvent } from '../model/event';
import { EventsStore, sortEvents } from './events.store';

const event = (id: string, title: string, startsAt: string, past = false): VyteEvent =>
  ({
    id,
    title,
    startsAt: new Date(startsAt),
    past,
    images: [] as EventImage[],
  }) as VyteEvent;

const image = (id: string, position: number): EventImage => ({
  id,
  url: `https://api.example.com/events/e1/images/${id}`,
  width: 1600,
  height: 900,
  position,
});

const DRAFT = { title: 'Neu', startsAt: new Date('2027-05-01T10:00:00.000Z') } as EventDraft;

class FakeEventsApi {
  events = [
    event('e1', 'Sommerfest', '2027-07-01T16:00:00.000Z'),
    event('e2', 'Hochzeit', '2027-09-01T12:00:00.000Z'),
    event('e0', 'Silvester', '2026-01-01T20:00:00.000Z', true),
  ];
  failWith: Error | undefined;

  private _respond<T>(value: () => T): Observable<T> {
    return this.failWith ? throwError(() => this.failWith) : of(value());
  }

  getAll(): Observable<VyteEvent[]> {
    return this._respond(() => [...this.events]);
  }

  getById(id: string): Observable<VyteEvent> {
    const found = this.events.find((existing) => existing.id === id);
    return found ? this._respond(() => found) : throwError(() => new Failure('not-found', 'Nope'));
  }

  create(draft: EventDraft): Observable<VyteEvent> {
    return this._respond(() => event('e3', draft.title, draft.startsAt.toISOString()));
  }

  update(id: string, draft: EventDraft): Observable<VyteEvent> {
    return this._respond(() => event(id, draft.title, draft.startsAt.toISOString()));
  }

  delete(): Observable<void> {
    return this._respond(() => undefined);
  }

  uploadImages(): Observable<EventImage[]> {
    return this._respond(() => [image('i1', 0), image('i2', 1)]);
  }

  reorderImages(_id: string, images: EventImage[]): Observable<EventImage[]> {
    return this._respond(() => images.map((existing, position) => ({ ...existing, position })));
  }

  deleteImage(): Observable<EventImage[]> {
    return this._respond(() => [image('i2', 0)]);
  }

  setSaveTheDate(id: string, note: string): Observable<VyteEvent> {
    return this._respond(() => withLink(id, { token: 'tok-1', note: note || null }));
  }

  deleteSaveTheDate(id: string): Observable<VyteEvent> {
    return this._respond(() => withLink(id, null));
  }

  renewSaveTheDateToken(id: string): Observable<VyteEvent> {
    return this._respond(() => withLink(id, { token: 'tok-2', note: 'Bald mehr' }));
  }

  enablePhotoStand(id: string): Observable<VyteEvent> {
    return this._respond(() => withStand(id, { token: 'stand-1' }));
  }

  disablePhotoStand(id: string): Observable<VyteEvent> {
    return this._respond(() => withStand(id, null));
  }

  renewPhotoStandToken(id: string): Observable<VyteEvent> {
    return this._respond(() => withStand(id, { token: 'stand-2' }));
  }
}

const withStand = (id: string, photoStand: unknown): VyteEvent =>
  ({ ...event(id, 'Sommerfest', '2027-07-01T16:00:00.000Z'), photoStand }) as unknown as VyteEvent;

const withLink = (id: string, saveTheDate: VyteEvent['saveTheDate']): VyteEvent =>
  ({ ...event(id, 'Sommerfest', '2027-07-01T16:00:00.000Z'), saveTheDate }) as VyteEvent;

describe('sortEvents', () => {
  it('puts upcoming events soonest first and past ones latest first', () => {
    const sorted = sortEvents([
      event('a', 'Später', '2027-09-01T00:00:00.000Z'),
      event('b', 'Lange her', '2025-01-01T00:00:00.000Z', true),
      event('c', 'Bald', '2027-05-01T00:00:00.000Z'),
      event('d', 'Neulich', '2026-06-01T00:00:00.000Z', true),
    ]);

    expect(sorted.map((existing) => existing.id)).toEqual(['c', 'a', 'd', 'b']);
  });
});

describe('EventsStore', () => {
  let api: FakeEventsApi;
  let store: EventsStore;

  const settle = () => TestBed.inject(ApplicationRef).whenStable();
  const ids = () => store.events().map((existing) => existing.id);

  beforeEach(async () => {
    api = new FakeEventsApi();
    TestBed.configureTestingModule({
      providers: [
        { provide: EventsApi, useValue: api },
        { provide: AuthStore, useValue: { me: signal({ id: 'u1' }) } },
        EventsStore,
      ],
    });
    store = TestBed.inject(EventsStore);
    store.loadEvents();
    await settle();
  });

  it('drops the events of the previous account when another one signs in', async () => {
    const me = signal<{ id: string } | undefined>({ id: 'u1' });
    TestBed.resetTestingModule();
    api = new FakeEventsApi();
    TestBed.configureTestingModule({
      providers: [
        { provide: EventsApi, useValue: api },
        { provide: AuthStore, useValue: { me } },
        EventsStore,
      ],
    });
    store = TestBed.inject(EventsStore);
    store.loadEvents();
    await settle();
    expect(store.events().length).toBeGreaterThan(0);

    me.set(undefined);
    await settle();
    expect(store.events()).toEqual([]);
  });

  it('loads the events and splits them into upcoming and past', () => {
    expect(store.eventsState().loadingState).toBe('success');
    expect(store.upcoming().map((existing) => existing.id)).toEqual(['e1', 'e2']);
    expect(store.past().map((existing) => existing.id)).toEqual(['e0']);
    expect(store.isEmpty()).toBe(false);
  });

  it('loads the list again when the page opens again', async () => {
    api.events = api.events.filter((existing) => existing.id !== 'e1');

    store.loadEvents();
    await settle();

    expect(ids()).toEqual(['e2', 'e0']);
  });

  it('reports a failed load with an empty list', async () => {
    api.failWith = new Failure('network', 'Offline');
    store.reload();
    await settle();

    expect(store.eventsState().failure?.kind).toBe('network');
    expect(store.events()).toEqual([]);
  });

  it('puts a created event in its place among the upcoming ones', async () => {
    const created = await store.create(DRAFT);

    expect(created?.id).toBe('e3');
    expect(ids()).toEqual(['e3', 'e1', 'e2', 'e0']);
  });

  it('moves an updated event to its new place and keeps the detail in sync', async () => {
    store.select('e1');
    await settle();

    await store.update('e1', {
      ...DRAFT,
      title: 'Spätsommer',
      startsAt: new Date('2027-10-01T10:00:00.000Z'),
    });

    expect(ids()).toEqual(['e2', 'e1', 'e0']);
    expect(store.event()?.title).toBe('Spätsommer');
  });

  it('removes a deleted event and clears its selection', async () => {
    store.select('e1');
    await settle();

    expect(await store.delete('e1')).toBe(true);
    expect(ids()).toEqual(['e2', 'e0']);
  });

  it('keeps the list when a write fails', async () => {
    api.failWith = new Failure('conflict', 'Over');

    expect(await store.delete('e1')).toBe(false);
    expect(store.mutationState().failure?.kind).toBe('conflict');
    expect(ids()).toEqual(['e1', 'e2', 'e0']);
  });

  it('replaces the images with the answer of every image request', async () => {
    store.select('e1');
    await settle();

    await store.uploadImages('e1', [new File(['a'], 'a.png')]);
    expect(store.event()?.images.map((existing) => existing.id)).toEqual(['i1', 'i2']);

    await store.reorderImages('e1', [image('i2', 1), image('i1', 0)]);
    expect(store.event()?.images.map((existing) => existing.id)).toEqual(['i2', 'i1']);

    await store.deleteImage('e1', 'i1');
    expect(store.event()?.images.map((existing) => existing.id)).toEqual(['i2']);
    expect(store.events().find((existing) => existing.id === 'e1')?.images).toHaveLength(1);
  });

  it('gives a failed image request a state of its own', async () => {
    api.failWith = new Failure('bad-request', 'Not an image');

    expect(await store.uploadImages('e1', [new File(['a'], 'a.png')])).toBeUndefined();
    expect(store.imageMutationState().failure?.kind).toBe('bad-request');
    expect(store.mutationState().loadingState).toBe('idle');
  });

  it('reports an event it does not know', async () => {
    store.select('nope');
    await settle();

    expect(store.eventState().failure?.kind).toBe('not-found');
    expect(store.event()).toBeUndefined();
  });

  it('clears the selection and the write states with select(undefined)', async () => {
    store.select('e1');
    await settle();
    expect(store.event()?.id).toBe('e1');
    api.failWith = new Failure('conflict', 'Over');
    await store.delete('e1');
    await store.uploadImages('e1', []);
    expect(store.mutationState().failure).toBeDefined();
    expect(store.imageMutationState().failure).toBeDefined();

    store.select(undefined);
    await settle();

    expect(store.event()).toBeUndefined();
    expect(store.mutationState().loadingState).toBe('idle');
    expect(store.imageMutationState().loadingState).toBe('idle');
  });

  it('keeps the images when an image request fails', async () => {
    store.select('e1');
    await settle();
    api.failWith = new Failure('server', 'Boom');

    expect(await store.deleteImage('e1', 'i1')).toBeUndefined();
    expect(await store.reorderImages('e1', [image('i1', 0)])).toBeUndefined();

    expect(store.imageMutationState().failure?.kind).toBe('server');
    expect(store.event()?.images).toEqual([]);
  });

  describe('save the date', () => {
    it('replaces the selected event and its entry in the list', async () => {
      store.select('e1');
      await settle();

      const result = await store.setSaveTheDate('e1', 'Bald mehr');
      expect(result?.saveTheDate).toEqual({ token: 'tok-1', note: 'Bald mehr' });
      expect(store.event()?.saveTheDate?.token).toBe('tok-1');
      expect(store.events().find((existing) => existing.id === 'e1')?.saveTheDate?.token).toBe(
        'tok-1',
      );

      await store.renewSaveTheDateToken('e1');
      expect(store.event()?.saveTheDate?.token).toBe('tok-2');

      await store.deleteSaveTheDate('e1');
      expect(store.event()?.saveTheDate).toBeNull();
      expect(ids()).toEqual(['e1', 'e2', 'e0']);
    });

    it('leaves the detail alone when another event was changed', async () => {
      store.select('e2');
      await settle();

      await store.setSaveTheDate('e1', '');

      expect(store.event()?.saveTheDate).toBeUndefined();
      expect(store.events().find((existing) => existing.id === 'e1')?.saveTheDate?.token).toBe(
        'tok-1',
      );
    });

    it('puts a failure in saveTheDateMutationState, not in mutationState', async () => {
      api.failWith = new Failure('conflict', 'Over');

      expect(await store.setSaveTheDate('e1', '')).toBeUndefined();
      expect(await store.deleteSaveTheDate('e1')).toBeUndefined();
      expect(await store.renewSaveTheDateToken('e1')).toBeUndefined();

      expect(store.saveTheDateMutationState().failure?.kind).toBe('conflict');
      expect(store.mutationState().loadingState).toBe('idle');
      expect(store.events().every((existing) => !existing.saveTheDate)).toBe(true);
    });

    it('is reset by select()', async () => {
      api.failWith = new Failure('conflict', 'Over');
      await store.setSaveTheDate('e1', '');
      expect(store.saveTheDateMutationState().failure).toBeDefined();

      store.select('e2');

      expect(store.saveTheDateMutationState().loadingState).toBe('idle');
    });
  });

  describe('photo stand', () => {
    const standOf = (target: VyteEvent | undefined) =>
      (target as unknown as { photoStand?: { token: string } | null } | undefined)?.photoStand;

    it('replaces the selected event and its entry in the list', async () => {
      store.select('e1');
      await settle();

      const result = await store.enablePhotoStand('e1');
      expect(standOf(result)?.token).toBe('stand-1');
      expect(standOf(store.event())?.token).toBe('stand-1');
      expect(standOf(store.events().find((existing) => existing.id === 'e1'))?.token).toBe(
        'stand-1',
      );

      await store.renewPhotoStandToken('e1');
      expect(standOf(store.event())?.token).toBe('stand-2');

      await store.disablePhotoStand('e1');
      expect(standOf(store.event())).toBeNull();
      expect(ids()).toEqual(['e1', 'e2', 'e0']);
    });

    it('leaves the detail alone when another event was changed', async () => {
      store.select('e2');
      await settle();

      await store.enablePhotoStand('e1');

      expect(standOf(store.event())).toBeUndefined();
      expect(standOf(store.events().find((existing) => existing.id === 'e1'))?.token).toBe(
        'stand-1',
      );
    });

    it('puts a failure in photoStandMutationState only', async () => {
      api.failWith = new Failure('conflict', 'Over');

      expect(await store.enablePhotoStand('e1')).toBeUndefined();
      expect(await store.disablePhotoStand('e1')).toBeUndefined();
      expect(await store.renewPhotoStandToken('e1')).toBeUndefined();

      expect(store.photoStandMutationState().failure?.kind).toBe('conflict');
      expect(store.saveTheDateMutationState().loadingState).toBe('idle');
      expect(store.mutationState().loadingState).toBe('idle');
      expect(store.events().every((existing) => !('photoStand' in existing))).toBe(true);
    });

    it('is reset by select()', async () => {
      api.failWith = new Failure('conflict', 'Over');
      await store.enablePhotoStand('e1');
      expect(store.photoStandMutationState().failure).toBeDefined();

      store.select('e2');

      expect(store.photoStandMutationState().loadingState).toBe('idle');
    });
  });

  describe('without loadEvents()', () => {
    it('does not request the list, also not when an event is selected', async () => {
      TestBed.resetTestingModule();
      const fake = new FakeEventsApi();
      const getAll = vi.spyOn(fake, 'getAll');
      TestBed.configureTestingModule({
        providers: [
          { provide: EventsApi, useValue: fake },
          { provide: AuthStore, useValue: { me: signal({ id: 'u1' }) } },
          EventsStore,
        ],
      });
      const lazy = TestBed.inject(EventsStore);
      lazy.select('e1');
      await settle();

      expect(getAll).not.toHaveBeenCalled();
      expect(lazy.events()).toEqual([]);
      expect(lazy.event()?.id).toBe('e1');

      lazy.loadEvents();
      await settle();

      expect(getAll).toHaveBeenCalledTimes(1);
      expect(lazy.events()).toHaveLength(3);
    });
  });
});
