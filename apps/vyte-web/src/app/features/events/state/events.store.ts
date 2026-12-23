import { computed, inject, Service, signal, untracked, WritableSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsApi } from '@api/events/events.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { AuthStore } from '@features/auth/public-api';
import { firstValueFrom, Observable } from 'rxjs';
import { EventDraft, EventImage, VyteEvent } from '../model/event';

/** Upcoming events soonest first, then past ones latest first, as the API sorts them. */
export function sortEvents(events: VyteEvent[]): VyteEvent[] {
  const byStart = [...events].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return [
    ...byStart.filter((event) => !event.past),
    ...byStart.filter((event) => event.past).reverse(),
  ];
}

/** Feature state for events. Provided in the feature routes, so it lives as long as the feature. */
@Service({ autoProvided: false })
export class EventsStore {
  private readonly _eventsApi = inject(EventsApi);
  private readonly _auth = inject(AuthStore);

  // Only the list page wants the list. The frame of an event provides this store as well and
  // must not load every event for it.
  private readonly _listWanted = signal(false);
  // The store outlives a sign-out, so the resources are keyed by the signed-in user. Another
  // account must never see the data of the one before.
  private readonly _events = rxResource({
    params: () => (this._listWanted() ? this._auth.me()?.id : undefined),
    stream: () => this._eventsApi.getAll(),
    defaultValue: [] as VyteEvent[],
  });

  private readonly _selectedId = signal<string | undefined>(undefined);
  private readonly _event = rxResource({
    params: () => {
      const id = this._selectedId();
      const userId = this._auth.me()?.id;
      return id && userId ? { id } : undefined;
    },
    stream: ({ params }) => this._eventsApi.getById(params.id),
  });

  private readonly _mutationState = signal<AsyncState>(idle());
  // Images are written after the event itself. With a state of their own, a failed upload does
  // not hide that the event was saved.
  private readonly _imageMutationState = signal<AsyncState>(idle());
  // A failed save the date must not read like a failed deletion of the event.
  private readonly _saveTheDateMutationState = signal<AsyncState>(idle());
  private readonly _photoStandMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly events = computed(() => (this._events.hasValue() ? this._events.value() : []));
  readonly upcoming = computed(() => this.events().filter((event) => !event.past));
  readonly past = computed(() => this.events().filter((event) => event.past));
  readonly isEmpty = computed(() => this.events().length === 0);
  readonly eventsState = asyncState(this._events);

  readonly event = computed(() => (this._event.hasValue() ? this._event.value() : undefined));
  readonly eventState = asyncState(this._event);

  /** State of the most recent create, update or delete. */
  readonly mutationState = this._mutationState.asReadonly();
  /** State of the most recent upload, reordering or deletion of images. */
  readonly imageMutationState = this._imageMutationState.asReadonly();
  /** State of the most recent change to the save-the-date page. */
  readonly saveTheDateMutationState = this._saveTheDateMutationState.asReadonly();
  /** State of the most recent change to the photo stand. */
  readonly photoStandMutationState = this._photoStandMutationState.asReadonly();

  /** Loads a single event. Pass `undefined` to clear the selection. */
  select(id: string | undefined): void {
    this._selectedId.set(id);
    this._mutationState.set(idle());
    this._imageMutationState.set(idle());
    this._saveTheDateMutationState.set(idle());
    this._photoStandMutationState.set(idle());
  }

  /**
   * Loads the list of events. The list page calls it when it opens. The store outlives the page,
   * so it loads again on coming back: the frame of an event has a store of its own, where the
   * event may have been deleted or changed in the meantime.
   */
  loadEvents(): void {
    if (untracked(this._listWanted)) {
      this.reload();
    }
    this._listWanted.set(true);
  }

  reload(): void {
    this._events.reload();
  }

  async create(draft: EventDraft): Promise<VyteEvent | undefined> {
    this._mutationState.set(loading());
    try {
      const event = await firstValueFrom(this._eventsApi.create(draft));
      this._changeEvents((events) => sortEvents([...events, event]));
      this._mutationState.set(success());
      return event;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async update(id: string, draft: EventDraft): Promise<VyteEvent | undefined> {
    this._mutationState.set(loading());
    try {
      const event = await firstValueFrom(this._eventsApi.update(id, draft));
      this._changeEvents((events) =>
        sortEvents([...events.filter((existing) => existing.id !== id), event]),
      );
      if (this._selectedId() === id) {
        this._event.set(event);
      }
      this._mutationState.set(success());
      return event;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async delete(id: string): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._eventsApi.delete(id));
      this._changeEvents((events) => events.filter((existing) => existing.id !== id));
      if (this._selectedId() === id) {
        this._selectedId.set(undefined);
      }
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Turns the save-the-date page on or changes its note. */
  async setSaveTheDate(id: string, note: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._saveTheDateMutationState,
      id,
      this._eventsApi.setSaveTheDate(id, note),
    );
  }

  async deleteSaveTheDate(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._saveTheDateMutationState,
      id,
      this._eventsApi.deleteSaveTheDate(id),
    );
  }

  async renewSaveTheDateToken(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._saveTheDateMutationState,
      id,
      this._eventsApi.renewSaveTheDateToken(id),
    );
  }

  async enablePhotoStand(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._photoStandMutationState,
      id,
      this._eventsApi.enablePhotoStand(id),
    );
  }

  async disablePhotoStand(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._photoStandMutationState,
      id,
      this._eventsApi.disablePhotoStand(id),
    );
  }

  async renewPhotoStandToken(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._photoStandMutationState,
      id,
      this._eventsApi.renewPhotoStandToken(id),
    );
  }

  /** Adds images to an event. The backend stores all of them or none. */
  async uploadImages(id: string, files: File[]): Promise<EventImage[] | undefined> {
    return this._writeImages(id, this._eventsApi.uploadImages(id, files));
  }

  /** `images` are all images of the event in their new order. The first is the cover. */
  async reorderImages(id: string, images: EventImage[]): Promise<EventImage[] | undefined> {
    return this._writeImages(id, this._eventsApi.reorderImages(id, images));
  }

  async deleteImage(id: string, imageId: string): Promise<EventImage[] | undefined> {
    return this._writeImages(id, this._eventsApi.deleteImage(id, imageId));
  }

  /** Every image request answers with all images of the event, which replace the old ones. */
  private async _writeImages(
    id: string,
    request: Observable<EventImage[]>,
  ): Promise<EventImage[] | undefined> {
    this._imageMutationState.set(loading());
    try {
      const images = await firstValueFrom(request);
      const withNewImages = (event: VyteEvent): VyteEvent =>
        event.id === id ? { ...event, images } : event;
      this._changeEvents((events) => events.map(withNewImages));
      if (this._selectedId() === id) {
        this._event.update((event) => event && withNewImages(event));
      }
      this._imageMutationState.set(success());
      return images;
    } catch (error) {
      this._imageMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /**
   * Save-the-date and photo-stand requests answer with the whole event, which replaces the
   * loaded one. Each part has its own state, so a failure shows where it happened.
   */
  private async _writeEvent(
    state: WritableSignal<AsyncState>,
    id: string,
    request: Observable<VyteEvent>,
  ): Promise<VyteEvent | undefined> {
    state.set(loading());
    try {
      const event = await firstValueFrom(request);
      this._changeEvents((events) =>
        events.map((existing) => (existing.id === id ? event : existing)),
      );
      if (this._selectedId() === id) {
        this._event.set(event);
      }
      state.set(success());
      return event;
    } catch (error) {
      state.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** Only a loaded list is changed. The frame of an event never loads it, see `loadEvents()`. */
  private _changeEvents(change: (events: VyteEvent[]) => VyteEvent[]): void {
    if (this._listWanted()) {
      this._events.update(change);
    }
  }
}
