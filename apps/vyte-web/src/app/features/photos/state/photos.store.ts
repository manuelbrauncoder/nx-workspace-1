import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { PhotosRepository } from '@api/photos/photos.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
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
  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly event = computed(() => (this._event.hasValue() ? this._event.value() : undefined));
  readonly eventState = asyncState(this._event);
  /** Newest first, as the API sends them. */
  readonly photos = computed(() => (this._photos.hasValue() ? this._photos.value() : []));
  readonly photosState = asyncState(this._photos);
  readonly hiddenCount = computed(() => this.photos().filter((photo) => photo.hidden).length);
  /** Only visible photos go into the ZIP. */
  readonly visibleCount = computed(() => this.photos().length - this.hiddenCount());

  /** State of the most recent hide, show or delete. */
  readonly mutationState = this._mutationState.asReadonly();

  select(eventId: string): void {
    this._eventId.set(eventId);
    this._mutationState.set(idle());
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
    if (!id) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const photo = await firstValueFrom(this._photosRepository.setHidden(id, photoId, hidden));
      this._photos.update((photos) =>
        photos.map((existing) => (existing.id === photoId ? photo : existing)),
      );
      this._mutationState.set(success());
      return photo;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async delete(photoId: string): Promise<boolean> {
    const id = this._eventId();
    if (!id) {
      return false;
    }

    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._photosRepository.delete(id, photoId));
      this._photos.update((photos) => photos.filter((existing) => existing.id !== photoId));
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }
}
