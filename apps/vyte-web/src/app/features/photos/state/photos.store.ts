import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { PhotosRepository } from '@api/photos/photos.repository';
import { asyncState } from '@core/state/async-state';
import { replaceById, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { Photo } from '../model/photo';

/**
 * State of the photos of one event as its hosts see them, and the event itself. Provided in the
 * feature routes, so it lives as long as the feature.
 */
@Service({ autoProvided: false })
export class PhotosStore {
  private readonly _photosRepository = inject(PhotosRepository);
  private readonly _eventsRepository = inject(EventsRepository);

  private readonly _eventId = signal<string | undefined>(undefined);

  private readonly _event = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._eventsRepository.getById(id),
  });
  private readonly _photos = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._photosRepository.getAll(id),
    defaultValue: [] as Photo[],
  });
  private readonly _mutation = mutation();

  readonly event = valueOr(this._event, undefined);
  readonly eventState = asyncState(this._event);
  /** Newest first, as the API sends them. */
  readonly photos = valueOr(this._photos, []);
  readonly photosState = asyncState(this._photos);
  readonly hiddenCount = computed(() => this.photos().filter((photo) => photo.hidden).length);
  /** Only visible photos go into the ZIP. */
  readonly visibleCount = computed(() => this.photos().length - this.hiddenCount());

  /** State of the most recent hide, show or delete. */
  readonly mutationState = this._mutation.state;

  select(eventId: string): void {
    this._eventId.set(eventId);
    this._mutation.reset();
  }

  reload(): void {
    this._event.reload();
    this._photos.reload();
  }

  photoUrl(photoId: string): string | undefined {
    const id = this._eventId();
    return id ? this._photosRepository.photoUrl(id, photoId) : undefined;
  }

  archiveUrl(): string | undefined {
    const id = this._eventId();
    return id ? this._photosRepository.archiveUrl(id) : undefined;
  }

  async setHidden(photoId: string, hidden: boolean): Promise<Photo | undefined> {
    const id = this._eventId();
    return id
      ? this._mutation.run(this._photosRepository.setHidden(id, photoId, hidden), (photo) =>
          patchResource(this._photos, replaceById(photo)),
        )
      : undefined;
  }

  async delete(photoId: string): Promise<boolean> {
    const id = this._eventId();
    return id
      ? this._mutation.succeeded(this._photosRepository.delete(id, photoId), () =>
          patchResource(this._photos, withoutId(photoId)),
        )
      : false;
  }
}
