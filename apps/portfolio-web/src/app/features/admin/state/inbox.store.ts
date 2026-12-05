import { computed, inject, linkedSignal, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ContactRepository } from '@api/contact/contact.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { AuthStore } from '@features/auth/public-api';
import { firstValueFrom } from 'rxjs';
import { ReceivedMessage } from '../model/admin';

/**
 * The messages of the contact form. Provided app-wide and not in the feature routes: the bell in
 * the header and the pages of the admin area show the same list. Only an admin loads it.
 */
@Service()
export class InboxStore {
  private readonly _contactRepository = inject(ContactRepository);
  private readonly _auth = inject(AuthStore);

  // Without params nothing is requested, and signing out drops what was loaded.
  private readonly _messages = rxResource({
    params: () => this._auth.isAdmin() || undefined,
    stream: () => this._contactRepository.getMessages(),
    defaultValue: [] as ReceivedMessage[],
  });
  private readonly _loadState = asyncState(this._messages);
  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly messages = computed(() => (this._messages.hasValue() ? this._messages.value() : []));
  /** A reload of a loaded list stays `success`, so an open page does not flash its skeleton. */
  readonly messagesState = linkedSignal<AsyncState, AsyncState>({
    source: this._loadState,
    computation: (state, previous) =>
      this._messages.status() === 'reloading' && previous?.value.loadingState === 'success'
        ? previous.value
        : state,
  });
  readonly unread = computed(() => this.messages().filter((message) => !message.read));
  readonly unreadCount = computed(() => this.unread().length);

  /** State of the most recent change or deletion of a message. */
  readonly mutationState = this._mutationState.asReadonly();

  reload(): void {
    this._messages.reload();
  }

  /** Drops the failure of an earlier write, e.g. when a page opens again. */
  resetMutations(): void {
    this._mutationState.set(idle());
  }

  async setRead(id: string, read: boolean): Promise<ReceivedMessage | undefined> {
    this._mutationState.set(loading());
    try {
      const message = await firstValueFrom(this._contactRepository.setRead(id, read));
      this._patch((messages) =>
        messages.map((existing) => (existing.id === id ? message : existing)),
      );
      this._mutationState.set(success());
      return message;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async deleteMessage(id: string): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._contactRepository.deleteMessage(id));
      this._patch((messages) => messages.filter((existing) => existing.id !== id));
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /**
   * Changes the loaded list, also while it reloads: the reload started before the write and would
   * bring the old state back, `update` cancels it. Before the first load there is nothing to
   * change, so the list loads instead.
   */
  private _patch(change: (messages: ReceivedMessage[]) => ReceivedMessage[]): void {
    const status = this._messages.status();
    if (status === 'resolved' || status === 'local' || status === 'reloading') {
      this._messages.update(change);
    } else {
      this._messages.reload();
    }
  }
}
