import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { GroupInvitationsApi } from '@api/group-invitations/group-invitations.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import type { GroupAnswer, PreviewImage } from '../model/invitation';

/**
 * The invitation of `/join/:token` and the answer through it. Provided on that route only. The
 * answer creates a guest, who has a personal link from then on.
 */
@Service({ autoProvided: false })
export class GroupInvitationStore {
  private readonly _groupInvitationsApi = inject(GroupInvitationsApi);

  private readonly _token = signal<string | undefined>(undefined);
  private readonly _invitation = rxResource({
    params: () => this._token(),
    stream: ({ params: token }) => this._groupInvitationsApi.getByToken(token),
  });
  private readonly _answerMutationState = signal<AsyncState>(idle());
  /** Token of the guest the answer created. */
  private readonly _guestToken = signal<string | undefined>(undefined);

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly invitation = computed(() =>
    this._invitation.hasValue() ? this._invitation.value() : undefined,
  );
  readonly invitationState = asyncState(this._invitation);
  readonly answerMutationState = this._answerMutationState.asReadonly();

  select(token: string): void {
    this._token.set(token);
    this._answerMutationState.set(idle());
    this._guestToken.set(undefined);
  }

  reload(): void {
    this._invitation.reload();
  }

  /**
   * Sends the answer and gives the token of the personal link. Every request creates a guest, so
   * a second call while one runs does nothing, and one after it gives the same token again.
   */
  async answer(answer: GroupAnswer): Promise<string | undefined> {
    const token = this._token();
    const guestToken = this._guestToken();
    if (guestToken) {
      return guestToken;
    }
    if (!token || this._answerMutationState().loadingState === 'loading') {
      return undefined;
    }

    this._answerMutationState.set(loading());
    try {
      const created = await firstValueFrom(this._groupInvitationsApi.answer(token, answer));
      this._guestToken.set(created);
      this._answerMutationState.set(success());
      return created;
    } catch (error) {
      const failure = toFailure(error);
      if (failure.kind === 'conflict') {
        await this._refresh(token);
      }
      this._answerMutationState.set(failed(failure));
      return undefined;
    }
  }

  imageUrl(imageId: string): string | undefined {
    const token = this._token();
    return token ? this._groupInvitationsApi.imageUrl(token, imageId) : undefined;
  }

  /** Preview image of the shared link; the page names it only while the event has a cover. */
  previewImage(): PreviewImage | undefined {
    const token = this._token();
    return token ? this._groupInvitationsApi.previewImage(token) : undefined;
  }

  calendarUrl(): string | undefined {
    const token = this._token();
    return token ? this._groupInvitationsApi.calendarUrl(token) : undefined;
  }

  /**
   * After a conflict the invitation tells why: closed, full or over. Not through `reload()`,
   * which would show the loading state in place of the form. When it fails, the conflict itself
   * is still there to show.
   */
  private async _refresh(token: string): Promise<void> {
    try {
      this._invitation.set(await firstValueFrom(this._groupInvitationsApi.getByToken(token)));
    } catch {
      // Keeps the invitation as it was.
    }
  }
}
