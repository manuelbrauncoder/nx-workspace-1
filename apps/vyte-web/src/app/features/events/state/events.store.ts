import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { asyncState } from '@core/state/async-state';
import { replaceById, updateById, withoutId } from '@core/state/list-updaters';
import { Mutation, mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { Observable } from 'rxjs';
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
  private readonly _eventsRepository = inject(EventsRepository);

  // Only the list page wants the list. The frame of an event provides this store as well and
  // must not load every event for it.
  private readonly _listWanted = signal(false);
  private readonly _events = rxResource({
    params: () => this._listWanted() || undefined,
    stream: () => this._eventsRepository.getAll(),
    defaultValue: [] as VyteEvent[],
  });

  private readonly _selectedId = signal<string | undefined>(undefined);
  private readonly _event = rxResource({
    params: () => this._selectedId(),
    stream: ({ params: id }) => this._eventsRepository.getById(id),
  });

  private readonly _mutation = mutation();
  // Images are written after the event itself. With a state of their own, a failed upload does
  // not hide that the event was saved.
  private readonly _imageMutation = mutation();
  // A failed save the date must not read like a failed deletion of the event.
  private readonly _saveTheDateMutation = mutation();
  private readonly _photoStandMutation = mutation();

  readonly events = valueOr(this._events, []);
  readonly upcoming = computed(() => this.events().filter((event) => !event.past));
  readonly past = computed(() => this.events().filter((event) => event.past));
  readonly isEmpty = computed(() => this.events().length === 0);
  readonly eventsState = asyncState(this._events);

  readonly event = valueOr(this._event, undefined);
  readonly eventState = asyncState(this._event);

  /** State of the most recent create, update or delete. */
  readonly mutationState = this._mutation.state;
  /** State of the most recent upload, reordering or deletion of images. */
  readonly imageMutationState = this._imageMutation.state;
  /** State of the most recent change to the save-the-date page. */
  readonly saveTheDateMutationState = this._saveTheDateMutation.state;
  /** State of the most recent change to the photo stand. */
  readonly photoStandMutationState = this._photoStandMutation.state;

  /** Loads a single event. Pass `undefined` to clear the selection. */
  select(id: string | undefined): void {
    this._selectedId.set(id);
    this._mutation.reset();
    this._imageMutation.reset();
    this._saveTheDateMutation.reset();
    this._photoStandMutation.reset();
  }

  /** Starts loading the list of events, once. */
  loadEvents(): void {
    this._listWanted.set(true);
  }

  reload(): void {
    this._events.reload();
  }

  create(draft: EventDraft): Promise<VyteEvent | undefined> {
    return this._mutation.run(this._eventsRepository.create(draft), (event) =>
      patchResource(this._events, (events) => sortEvents([...events, event])),
    );
  }

  update(id: string, draft: EventDraft): Promise<VyteEvent | undefined> {
    return this._mutation.run(this._eventsRepository.update(id, draft), (event) => {
      patchResource(this._events, (events) =>
        sortEvents([...events.filter((existing) => existing.id !== id), event]),
      );
      if (this._selectedId() === id) {
        this._event.set(event);
      }
    });
  }

  delete(id: string): Promise<boolean> {
    return this._mutation.succeeded(this._eventsRepository.delete(id), () => {
      patchResource(this._events, withoutId(id));
      if (this._selectedId() === id) {
        this._selectedId.set(undefined);
      }
    });
  }

  /** Turns the save-the-date page on or changes its note. */
  async setSaveTheDate(id: string, note: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._saveTheDateMutation,
      id,
      this._eventsRepository.setSaveTheDate(id, note),
    );
  }

  async deleteSaveTheDate(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._saveTheDateMutation,
      id,
      this._eventsRepository.deleteSaveTheDate(id),
    );
  }

  async renewSaveTheDateToken(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._saveTheDateMutation,
      id,
      this._eventsRepository.renewSaveTheDateToken(id),
    );
  }

  async enablePhotoStand(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._photoStandMutation,
      id,
      this._eventsRepository.enablePhotoStand(id),
    );
  }

  async disablePhotoStand(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._photoStandMutation,
      id,
      this._eventsRepository.disablePhotoStand(id),
    );
  }

  async renewPhotoStandToken(id: string): Promise<VyteEvent | undefined> {
    return this._writeEvent(
      this._photoStandMutation,
      id,
      this._eventsRepository.renewPhotoStandToken(id),
    );
  }

  /** Adds images to an event. The backend stores all of them or none. */
  async uploadImages(id: string, files: File[]): Promise<EventImage[] | undefined> {
    return this._writeImages(id, this._eventsRepository.uploadImages(id, files));
  }

  /** `images` are all images of the event in their new order. The first is the cover. */
  async reorderImages(id: string, images: EventImage[]): Promise<EventImage[] | undefined> {
    return this._writeImages(id, this._eventsRepository.reorderImages(id, images));
  }

  async deleteImage(id: string, imageId: string): Promise<EventImage[] | undefined> {
    return this._writeImages(id, this._eventsRepository.deleteImage(id, imageId));
  }

  /** Every image request answers with all images of the event, which replace the old ones. */
  private _writeImages(
    id: string,
    request: Observable<EventImage[]>,
  ): Promise<EventImage[] | undefined> {
    return this._imageMutation.run(request, (images) => {
      const patch = (event: VyteEvent): VyteEvent => ({ ...event, images });
      patchResource(this._events, updateById(id, patch));
      if (this._selectedId() === id) {
        patchResource(this._event, (event) => event && patch(event));
      }
    });
  }

  /**
   * Save-the-date and photo-stand requests answer with the whole event, which replaces the
   * loaded one. Each part has its own state, so a failure shows where it happened.
   */
  private _writeEvent(
    target: Mutation,
    id: string,
    request: Observable<VyteEvent>,
  ): Promise<VyteEvent | undefined> {
    return target.run(request, (event) => {
      patchResource(this._events, replaceById(event));
      if (this._selectedId() === id) {
        this._event.set(event);
      }
    });
  }
}
