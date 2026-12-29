import { inject, Service, signal } from '@angular/core';
import { ContactApi } from '@api/contact/contact.api';
import { PlausibleTracker } from '@core/analytics/plausible-tracker';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { ContactMessage } from '../model/contact-message';

/** Name of the goal in Plausible. Only that a message was sent, nothing of its content. */
const SENT_EVENT = 'Contact message';

/** State of the contact form. Provided in the feature routes, so it lives as long as the page. */
@Service({ autoProvided: false })
export class ContactStore {
  private readonly _contactApi = inject(ContactApi);
  private readonly _plausible = inject(PlausibleTracker);

  private readonly _mutationState = signal<AsyncState>(idle());

  /** State of the most recent attempt to send a message. */
  readonly mutationState = this._mutationState.asReadonly();

  /** Resolves with `true` once the backend took the message, `false` when sending failed. */
  async send(message: ContactMessage): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._contactApi.send(message));
      this._mutationState.set(success());
      this._plausible.track(SENT_EVENT);
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Drops the failure of an earlier attempt, e.g. when the visitor edits the form again. */
  resetMutations(): void {
    this._mutationState.set(idle());
  }
}
