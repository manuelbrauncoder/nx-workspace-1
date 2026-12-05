import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { TeamRepository } from '@api/team/team.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { AuthStore } from '@features/auth/public-api';
import { firstValueFrom } from 'rxjs';
import { EditorInvite, Member } from '../model/team';

/**
 * State of the team of one event: the event, its members and, for the owner, the open invites.
 * Provided in the feature routes, so it lives as long as the feature.
 */
@Service({ autoProvided: false })
export class TeamStore {
  private readonly _teamRepository = inject(TeamRepository);
  private readonly _eventsRepository = inject(EventsRepository);
  private readonly _auth = inject(AuthStore);

  private readonly _eventId = signal<string | undefined>(undefined);

  private readonly _event = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._eventsRepository.getById(id),
  });
  private readonly _members = rxResource({
    params: () => this._eventId(),
    stream: ({ params: id }) => this._teamRepository.getMembers(id),
    defaultValue: [] as Member[],
  });

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly event = computed(() => (this._event.hasValue() ? this._event.value() : undefined));
  readonly eventState = asyncState(this._event);
  readonly members = computed(() => (this._members.hasValue() ? this._members.value() : []));
  readonly membersState = asyncState(this._members);

  /** The signed-in user in this team. From the members, so it follows a handover at once. */
  readonly me = computed(() => this.members().find((m) => m.userId === this._auth.me()?.id));
  readonly isOwner = computed(() => this.me()?.role === 'owner');

  /** Only the owner may see the invites, the API refuses everyone else with a 403. */
  private readonly _invites = rxResource({
    params: () => (this.isOwner() ? this._eventId() : undefined),
    stream: ({ params: id }) => this._teamRepository.getInvites(id),
    defaultValue: [] as EditorInvite[],
  });
  readonly invites = computed(() => (this._invites.hasValue() ? this._invites.value() : []));
  readonly invitesState = asyncState(this._invites);

  // Each part of the page shows its own failure: the members and the invites.
  private readonly _memberMutationState = signal<AsyncState>(idle());
  private readonly _inviteMutationState = signal<AsyncState>(idle());

  /** State of the most recent removal, handover or leaving. */
  readonly memberMutationState = this._memberMutationState.asReadonly();
  /** State of the most recent new or revoked invite. */
  readonly inviteMutationState = this._inviteMutationState.asReadonly();

  select(eventId: string): void {
    this._eventId.set(eventId);
    this._memberMutationState.set(idle());
    this._inviteMutationState.set(idle());
  }

  reload(): void {
    this._event.reload();
    this._members.reload();
  }

  reloadInvites(): void {
    this._invites.reload();
  }

  /** The new link goes to the top of the open links. */
  async createInvite(): Promise<EditorInvite | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._inviteMutationState.set(loading());
    try {
      const invite = await firstValueFrom(this._teamRepository.createInvite(id));
      this._invites.update((invites) => [invite, ...invites]);
      this._inviteMutationState.set(success());
      return invite;
    } catch (error) {
      this._inviteMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async deleteInvite(inviteId: string): Promise<boolean> {
    const id = this._eventId();
    if (!id) {
      return false;
    }

    this._inviteMutationState.set(loading());
    try {
      await firstValueFrom(this._teamRepository.deleteInvite(id, inviteId));
      this._invites.update((invites) => invites.filter((invite) => invite.id !== inviteId));
      this._inviteMutationState.set(success());
      return true;
    } catch (error) {
      this._inviteMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  async deleteMember(userId: string): Promise<boolean> {
    const id = this._eventId();
    if (!id) {
      return false;
    }

    this._memberMutationState.set(loading());
    try {
      await firstValueFrom(this._teamRepository.deleteMember(id, userId));
      this._members.update((members) => members.filter((member) => member.userId !== userId));
      this._memberMutationState.set(success());
      return true;
    } catch (error) {
      this._memberMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** The editor becomes owner, the signed-in owner an editor. The invites are then not theirs. */
  async handOver(userId: string): Promise<Member[] | undefined> {
    const id = this._eventId();
    if (!id) {
      return undefined;
    }

    this._memberMutationState.set(loading());
    try {
      const members = await firstValueFrom(this._teamRepository.handOver(id, userId));
      this._members.set(members);
      this._memberMutationState.set(success());
      return members;
    } catch (error) {
      this._memberMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** The signed-in editor leaves. The page then has nothing left to show. */
  async leave(): Promise<boolean> {
    const id = this._eventId();
    const me = this.me();
    if (!id || !me) {
      return false;
    }

    this._memberMutationState.set(loading());
    try {
      await firstValueFrom(this._teamRepository.deleteMember(id, me.userId));
      this._memberMutationState.set(success());
      return true;
    } catch (error) {
      this._memberMutationState.set(failed(toFailure(error)));
      return false;
    }
  }
}
