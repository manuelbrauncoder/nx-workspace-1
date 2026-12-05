import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EventsRepository } from '@api/events/events.repository';
import { TeamRepository } from '@api/team/team.repository';
import { asyncState } from '@core/state/async-state';
import { prepend, withoutId } from '@core/state/list-updaters';
import { Mutation, mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { AuthStore } from '@features/auth/public-api';
import { Observable } from 'rxjs';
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

  readonly event = valueOr(this._event, undefined);
  readonly eventState = asyncState(this._event);
  readonly members = valueOr(this._members, []);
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
  readonly invites = valueOr(this._invites, []);
  readonly invitesState = asyncState(this._invites);

  // Each part of the page shows its own failure: the members and the invites.
  private readonly _memberMutation = mutation();
  private readonly _inviteMutation = mutation();

  /** State of the most recent removal, handover or leaving. */
  readonly memberMutationState = this._memberMutation.state;
  /** State of the most recent new or revoked invite. */
  readonly inviteMutationState = this._inviteMutation.state;

  select(eventId: string): void {
    this._eventId.set(eventId);
    this._memberMutation.reset();
    this._inviteMutation.reset();
  }

  reload(): void {
    this._event.reload();
    this._members.reload();
  }

  reloadInvites(): void {
    this._invites.reload();
  }

  /** The new link goes to the top of the open links. */
  createInvite(): Promise<EditorInvite | undefined> {
    return this._run(
      this._inviteMutation,
      (id) => this._teamRepository.createInvite(id),
      (invite) => patchResource(this._invites, prepend(invite)),
    );
  }

  revokeInvite(inviteId: string): Promise<boolean> {
    return this._succeeded(
      this._inviteMutation,
      (id) => this._teamRepository.deleteInvite(id, inviteId),
      () => patchResource(this._invites, withoutId(inviteId)),
    );
  }

  removeMember(userId: string): Promise<boolean> {
    return this._succeeded(
      this._memberMutation,
      (id) => this._teamRepository.removeMember(id, userId),
      () => patchResource(this._members, (members) => members.filter((m) => m.userId !== userId)),
    );
  }

  /** The editor becomes owner, the signed-in owner an editor. The invites are then not theirs. */
  handOver(userId: string): Promise<Member[] | undefined> {
    return this._run(
      this._memberMutation,
      (id) => this._teamRepository.handOver(id, userId),
      (members) => this._members.set(members),
    );
  }

  /** The signed-in editor leaves. The page then has nothing left to show. */
  async leave(): Promise<boolean> {
    const me = this.me();
    if (!me) {
      return false;
    }
    return this._succeeded(this._memberMutation, (id) =>
      this._teamRepository.removeMember(id, me.userId),
    );
  }

  /** Writes only once the event is known; without it there is nothing to write to. */
  private async _run<T>(
    target: Mutation,
    request: (eventId: string) => Observable<T>,
    onSuccess?: (result: T) => void,
  ): Promise<T | undefined> {
    const id = this._eventId();
    return id ? target.run(request(id), onSuccess) : undefined;
  }

  private async _succeeded<T>(
    target: Mutation,
    request: (eventId: string) => Observable<T>,
    onSuccess?: (result: T) => void,
  ): Promise<boolean> {
    const id = this._eventId();
    return id ? target.succeeded(request(id), onSuccess) : false;
  }
}
