import { inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RsvpRepository } from '@api/rsvp/rsvp.repository';
import { asyncState } from '@core/state/async-state';
import { mutation } from '@core/state/mutation';
import { valueOr } from '@core/state/resource-value';
import type { PreviewImage } from '../model/invitation';
import { Invitation, RsvpAnswer } from '../model/invitation';

/**
 * The invitation of `/rsvp/:token` and the answer of the guest. Provided on that route only. The
 * guest has no account, the token in the address is all the page knows.
 */
@Service({ autoProvided: false })
export class RsvpStore {
  private readonly _rsvpRepository = inject(RsvpRepository);

  private readonly _token = signal<string | undefined>(undefined);
  private readonly _invitation = rxResource({
    params: () => this._token(),
    stream: ({ params: token }) => this._rsvpRepository.getByToken(token),
  });
  private readonly _mutation = mutation();

  readonly invitation = valueOr(this._invitation, undefined);
  readonly invitationState = asyncState(this._invitation);
  /** State of the most recent answer. */
  readonly answerMutationState = this._mutation.state;

  select(token: string): void {
    this._token.set(token);
    this._mutation.reset();
  }

  reload(): void {
    this._invitation.reload();
  }

  resetMutations(): void {
    this._mutation.reset();
  }

  /** Saves the answer. The API answers with the whole invitation, which replaces the old one. */
  async answer(answer: RsvpAnswer): Promise<Invitation | undefined> {
    const token = this._token();
    if (!token) {
      return undefined;
    }
    return this._mutation.run(this._rsvpRepository.answer(token, answer), (invitation) =>
      this._invitation.set(invitation),
    );
  }

  imageUrl(imageId: string): string | undefined {
    const token = this._token();
    return token ? this._rsvpRepository.imageUrl(token, imageId) : undefined;
  }

  /** Preview image of the shared link; the page names it only while the event has a cover. */
  previewImage(): PreviewImage | undefined {
    const token = this._token();
    return token ? this._rsvpRepository.previewImage(token) : undefined;
  }

  calendarUrl(): string | undefined {
    const token = this._token();
    return token ? this._rsvpRepository.calendarUrl(token) : undefined;
  }
}
