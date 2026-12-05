import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { InvitesRepository } from '@api/invites/invites.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { AuthStore } from '@features/auth/public-api';
import { firstValueFrom } from 'rxjs';
import { Registration, VyteEvent } from '../model/invite';

/**
 * The editor invite of `/invite/:token`: to which event and from whom, and joining it. Provided
 * on that route only.
 */
@Service({ autoProvided: false })
export class InviteStore {
  private readonly _invitesRepository = inject(InvitesRepository);
  private readonly _auth = inject(AuthStore);

  private readonly _token = signal<string | undefined>(undefined);
  private readonly _preview = rxResource({
    params: () => this._token(),
    stream: ({ params: token }) => this._invitesRepository.getByToken(token),
  });
  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly preview = computed(() => (this._preview.hasValue() ? this._preview.value() : undefined));
  readonly previewState = asyncState(this._preview);
  /** State of the most recent accept or sign-up. */
  readonly mutationState = this._mutationState.asReadonly();

  select(token: string): void {
    this._token.set(token);
    this._mutationState.set(idle());
  }

  reload(): void {
    this._preview.reload();
  }

  /** The signed-in user becomes an editor. A member just gets the event. */
  async accept(): Promise<VyteEvent | undefined> {
    const token = this._token();
    if (!token) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const event = await firstValueFrom(this._invitesRepository.accept(token));
      this._mutationState.set(success());
      return event;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /**
   * Creates the account and joins the event. The answer is the event, so the signed-in user is
   * loaded afterwards: the header and the guards need to know them.
   */
  async signUp(registration: Registration): Promise<VyteEvent | undefined> {
    const token = this._token();
    if (!token) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const event = await firstValueFrom(this._invitesRepository.signUp(token, registration));
      // The page needs the signed-in user once this resolves.
      await this._auth.getMe();
      this._mutationState.set(success());
      return event;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }
}
