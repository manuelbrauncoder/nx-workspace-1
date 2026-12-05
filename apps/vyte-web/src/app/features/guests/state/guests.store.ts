import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { GuestsRepository } from '@api/guests/guests.repository';
import { asyncState } from '@core/state/async-state';
import { append, replaceById, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { Observable } from 'rxjs';
import { Guest, GuestDraft, GuestsBulk, GuestsExportLanguage, HostAnswer } from '../model/guest';
import { countGuests } from '../model/guest-list';

/**
 * State of the guest list of one event, and the event itself. Provided in the feature routes, so
 * it lives as long as the feature.
 */
@Service({ autoProvided: false })
export class GuestsStore {
  private readonly _guestsRepository = inject(GuestsRepository);
  private readonly _eventsRepository = inject(EventsRepository);

  private readonly _eventId = signal<string | undefined>(undefined);

  private readonly _event = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._eventsRepository.getById(id),
  });
  private readonly _guests = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._guestsRepository.getAll(id),
    defaultValue: [] as Guest[],
  });

  private readonly _mutation = mutation();

  readonly event = valueOr(this._event, undefined);
  readonly eventState = asyncState(this._event);

  /** Sorted by name, as the API sends them. */
  readonly guests = valueOr(this._guests, []);
  readonly guestsState = asyncState(this._guests);
  /** Counted from the list, so they follow every change at once. */
  readonly counts = computed(() => countGuests(this.guests()));

  /** State of the most recent change to a guest. */
  readonly mutationState = this._mutation.state;

  /** Loads the event and its guests. */
  select(eventId: string): void {
    this._eventId.set(eventId);
    this._mutation.reset();
  }

  reload(): void {
    this._event.reload();
    this._guests.reload();
  }

  /** Drops the failure of an earlier change, e.g. when a dialog opens. */
  resetMutations(): void {
    this._mutation.reset();
  }

  exportUrl(language: GuestsExportLanguage): string | undefined {
    const id = this._eventId();
    return id ? this._guestsRepository.exportUrl(id, language) : undefined;
  }

  create(draft: GuestDraft): Promise<Guest | undefined> {
    return this._write(
      (id) => this._guestsRepository.create(id, draft),
      (guest) => patchResource(this._guests, append(guest)),
    );
  }

  createBulk(bulk: GuestsBulk): Promise<Guest[] | undefined> {
    return this._write(
      (id) => this._guestsRepository.createBulk(id, bulk),
      (added) => patchResource(this._guests, append(...added)),
    );
  }

  update(guestId: string, draft: GuestDraft): Promise<Guest | undefined> {
    return this._replace((id) => this._guestsRepository.update(id, guestId, draft));
  }

  setResponse(guestId: string, answer: HostAnswer): Promise<Guest | undefined> {
    return this._replace((id) => this._guestsRepository.setResponse(id, guestId, answer));
  }

  renewToken(guestId: string): Promise<Guest | undefined> {
    return this._replace((id) => this._guestsRepository.renewToken(id, guestId));
  }

  renewPhotoToken(guestId: string): Promise<Guest | undefined> {
    return this._replace((id) => this._guestsRepository.renewPhotoToken(id, guestId));
  }

  async delete(guestId: string): Promise<boolean> {
    const id = this._eventId();
    return id
      ? this._mutation.succeeded(this._guestsRepository.delete(id, guestId), () =>
          patchResource(this._guests, withoutId(guestId)),
        )
      : false;
  }

  /** Writes only once the event is known; without it there is nothing to write to. */
  private async _write<T>(
    request: (eventId: string) => Observable<T>,
    onSuccess?: (result: T) => void,
  ): Promise<T | undefined> {
    const id = this._eventId();
    return id ? this._mutation.run(request(id), onSuccess) : undefined;
  }

  /** A write that answers with the changed guest, which replaces the old one in the list. */
  private _replace(request: (eventId: string) => Observable<Guest>): Promise<Guest | undefined> {
    return this._write(request, (guest) => patchResource(this._guests, replaceById(guest)));
  }
}
