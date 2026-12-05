import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { GuestsRepository } from '@api/guests/guests.repository';
import { asyncState } from '@core/state/async-state';
import { Guest } from '../model/print';

/** The event and its guests for the print page. Provided in the feature routes. */
@Service({ autoProvided: false })
export class PrintStore {
  private readonly _eventsRepository = inject(EventsRepository);
  private readonly _guestsRepository = inject(GuestsRepository);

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

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly event = computed(() => (this._event.hasValue() ? this._event.value() : undefined));
  readonly eventState = asyncState(this._event);
  readonly guests = computed(() => (this._guests.hasValue() ? this._guests.value() : []));
  readonly guestsState = asyncState(this._guests);

  select(eventId: string): void {
    this._eventId.set(eventId);
  }

  reload(): void {
    this._event.reload();
    this._guests.reload();
  }
}
