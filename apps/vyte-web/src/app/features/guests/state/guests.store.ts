import { computed, inject, Service, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsApi } from '@api/events/events.api';
import { GuestGroupsApi } from '@api/guest-groups/guest-groups.api';
import { GuestsApi } from '@api/guests/guests.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom, Observable } from 'rxjs';
import {
  Guest,
  GuestDraft,
  GuestGroup,
  GuestGroupDraft,
  GuestsBulk,
  GuestsExportLanguage,
  HostAnswer,
} from '../model/guest';
import { countGuests } from '../model/guest-list';

/**
 * State of the guest list of one event, its groups, and the event itself. Provided in the feature
 * routes, so it lives as long as the feature and its pages share it.
 */
@Service({ autoProvided: false })
export class GuestsStore {
  private readonly _guestsApi = inject(GuestsApi);
  private readonly _groupsApi = inject(GuestGroupsApi);
  private readonly _eventsApi = inject(EventsApi);

  private readonly _eventId = signal<string | undefined>(undefined);

  private readonly _event = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._eventsApi.getById(id),
  });
  private readonly _guests = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._guestsApi.getAll(id),
    defaultValue: [] as Guest[],
  });
  private readonly _groups = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._groupsApi.getAll(id),
    defaultValue: [] as GuestGroup[],
  });

  private readonly _mutationState = signal<AsyncState>(idle());
  private readonly _groupMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly event = computed(() => (this._event.hasValue() ? this._event.value() : undefined));
  readonly eventState = asyncState(this._event);

  /** Sorted by name, as the API sends them. */
  readonly guests = computed(() => (this._guests.hasValue() ? this._guests.value() : []));
  readonly guestsState = asyncState(this._guests);
  /** Counted from the list, so they follow every change at once. */
  readonly counts = computed(() => countGuests(this.guests()));

  /** Oldest first, as the API sends them. */
  readonly groups = computed(() => (this._groups.hasValue() ? this._groups.value() : []));
  readonly groupsState = asyncState(this._groups);

  /** State of the most recent change to a guest. */
  readonly mutationState = this._mutationState.asReadonly();
  /** State of the most recent change to a group. */
  readonly groupMutationState = this._groupMutationState.asReadonly();

  /**
   * Loads the event, its guests and its groups. Each page calls it when it opens. The store
   * outlives the pages, so for the same event it loads again: the event may have been edited and
   * guests may have answered in the meantime.
   */
  select(eventId: string): void {
    if (untracked(this._eventId) === eventId) {
      this.reload();
    }
    this._eventId.set(eventId);
    this.resetMutations();
  }

  reload(): void {
    this._event.reload();
    this._guests.reload();
    this._groups.reload();
  }

  /** Drops the failure of an earlier change, e.g. when a dialog opens. */
  resetMutations(): void {
    this._mutationState.set(idle());
    this._groupMutationState.set(idle());
  }

  exportUrl(language: GuestsExportLanguage): string | undefined {
    const id = this._eventId();
    return id ? this._guestsApi.exportUrl(id, language) : undefined;
  }

  async create(draft: GuestDraft): Promise<Guest | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const guest = await firstValueFrom(this._guestsApi.create(id, draft));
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
      const added = await firstValueFrom(this._guestsApi.createBulk(id, bulk));
      this._guests.update((guests) => [...guests, ...added]);
      this._mutationState.set(success());
      return added;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  update(guestId: string, draft: GuestDraft): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsApi.update(id, guestId, draft));
  }

  setResponse(guestId: string, answer: HostAnswer): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsApi.setResponse(id, guestId, answer));
  }

  renewToken(guestId: string): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsApi.renewToken(id, guestId));
  }

  renewPhotoToken(guestId: string): Promise<Guest | undefined> {
    return this._writeGuest(guestId, (id) => this._guestsApi.renewPhotoToken(id, guestId));
  }

  async delete(guestId: string): Promise<boolean> {
    const id = this._eventId();
    if (!id) {
      return false;
    }

    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._guestsApi.delete(id, guestId));
      this._guests.update((guests) => guests.filter((existing) => existing.id !== guestId));
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  async createGroup(draft: GuestGroupDraft): Promise<GuestGroup | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._groupMutationState.set(loading());
    try {
      const group = await firstValueFrom(this._groupsApi.create(id, draft));
      this._groups.update((groups) => [...groups, group]);
      this._groupMutationState.set(success());
      return group;
    } catch (error) {
      this._groupMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  updateGroup(groupId: string, draft: GuestGroupDraft): Promise<GuestGroup | undefined> {
    return this._writeGroup(groupId, (id) => this._groupsApi.update(id, groupId, draft));
  }

  /** A new link for the group, also turns a link on again. */
  renewGroupToken(groupId: string): Promise<GuestGroup | undefined> {
    return this._writeGroup(groupId, (id) => this._groupsApi.renewToken(id, groupId));
  }

  /** Turns the link of the group off. */
  deleteGroupToken(groupId: string): Promise<GuestGroup | undefined> {
    return this._writeGroup(groupId, (id) => this._groupsApi.deleteToken(id, groupId));
  }

  /** The guests of the group stay on the list, without a group. */
  async deleteGroup(groupId: string): Promise<boolean> {
    const id = this._eventId();
    if (!id) {
      return false;
    }

    this._groupMutationState.set(loading());
    try {
      await firstValueFrom(this._groupsApi.delete(id, groupId));
      this._groups.update((groups) => groups.filter((existing) => existing.id !== groupId));
      if (this._guests.hasValue()) {
        this._guests.update((guests) =>
          guests.map((guest) => (guest.groupId === groupId ? { ...guest, groupId: null } : guest)),
        );
      }
      this._groupMutationState.set(success());
      return true;
    } catch (error) {
      this._groupMutationState.set(failed(toFailure(error)));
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

  /** The same for a group. */
  private async _writeGroup(
    groupId: string,
    request: (eventId: string) => Observable<GuestGroup>,
  ): Promise<GuestGroup | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._groupMutationState.set(loading());
    try {
      const group = await firstValueFrom(request(id));
      this._groups.update((groups) =>
        groups.map((existing) => (existing.id === groupId ? group : existing)),
      );
      this._groupMutationState.set(success());
      return group;
    } catch (error) {
      this._groupMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }
}
