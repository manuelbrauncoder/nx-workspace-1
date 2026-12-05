import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { GuestsRepository } from '@api/guests/guests.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom, Observable } from 'rxjs';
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

  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly event = computed(() => (this._event.hasValue() ? this._event.value() : undefined));
  readonly eventState = asyncState(this._event);

  /** Sorted by name, as the API sends them. */
  readonly guests = computed(() => (this._guests.hasValue() ? this._guests.value() : []));
  readonly guestsState = asyncState(this._guests);
  /** Counted from the list, so they follow every change at once. */
  readonly counts = computed(() => countGuests(this.guests()));

  /** State of the most recent change to a guest. */
  readonly mutationState = this._mutationState.asReadonly();

  /** Loads the event and its guests. */
  select(eventId: string): void {
    this._eventId.set(eventId);
    this._mutationState.set(idle());
  }

  reload(): void {
    this._event.reload();
    this._guests.reload();
  }

  /** Drops the failure of an earlier change, e.g. when a dialog opens. */
  resetMutations(): void {
    this._mutationState.set(idle());
  }

  exportUrl(language: GuestsExportLanguage): string | undefined {
    const id = this._eventId();
    return id ? this._guestsRepository.exportUrl(id, language) : undefined;
  }

  async create(draft: GuestDraft): Promise<Guest | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const guest = await firstValueFrom(this._guestsRepository.create(id, draft));
      this._guests.update((guests) => [...guests, guest]);
      this._mutationState.set(success());
      return guest;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async createBulk(bulk: GuestsBulk): Promise<Guest[] | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const added = await firstValueFrom(this._guestsRepository.createBulk(id, bulk));
      this._guests.update((guests) => [...guests, ...added]);
      this._mutationState.set(success());
      return added;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  update(guestId: string, draft: GuestDraft): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsRepository.update(id, guestId, draft));
  }

  setResponse(guestId: string, answer: HostAnswer): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) =>
      this._guestsRepository.setResponse(id, guestId, answer),
    );
  }

  renewToken(guestId: string): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsRepository.renewToken(id, guestId));
  }

  renewPhotoToken(guestId: string): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsRepository.renewPhotoToken(id, guestId));
  }

  async delete(guestId: string): Promise<boolean> {
    const id = this._eventId();
    if (!id) {
      return false;
    }

    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._guestsRepository.delete(id, guestId));
      this._guests.update((guests) => guests.filter((existing) => existing.id !== guestId));
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** A write that answers with the changed guest, which replaces the old one in the list. */
  private async _writeGuest(
    guestId: string,
    request: (eventId: string) => Observable<Guest>,
  ): Promise<Guest | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const guest = await firstValueFrom(request(id));
      this._guests.update((guests) =>
        guests.map((existing) => (existing.id === guestId ? guest : existing)),
      );
      this._mutationState.set(success());
      return guest;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }
}
