import { inject, Service, signal } from '@angular/core';
import { ContactRepository } from '@api/contact/contact.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { ContactMessage } from '../model/contact-message';

/** State of the contact form. Provided in the feature routes, so it lives as long as the page. */
@Service({ autoProvided: false })
export class ContactStore {
  private readonly _contactRepository = inject(ContactRepository);

  private readonly _mutationState = signal<AsyncState>(idle());

  /** State of the most recent attempt to send a message. */
  readonly mutationState = this._mutationState.asReadonly();

  /** Resolves with `true` once the backend took the message, `false` when sending failed. */
  async send(message: ContactMessage): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._contactRepository.send(message));
      this._mutationState.set(success());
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
