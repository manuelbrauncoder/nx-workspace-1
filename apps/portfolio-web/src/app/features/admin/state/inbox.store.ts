import { computed, inject, linkedSignal, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ContactRepository } from '@api/contact/contact.repository';
import { AsyncState, asyncState } from '@core/state/async-state';
import { replaceById, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { valueOr } from '@core/state/resource-value';
import { AuthStore } from '@features/auth/public-api';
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
  private readonly _mutation = mutation();

  readonly messages = valueOr(this._messages, []);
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
  readonly mutationState = this._mutation.state;

  reload(): void {
    this._messages.reload();
  }

  /** Drops the failure of an earlier write, e.g. when a page opens again. */
  resetMutations(): void {
    this._mutation.reset();
  }

  setRead(id: string, read: boolean): Promise<ReceivedMessage | undefined> {
    return this._mutation.run(this._contactRepository.setRead(id, read), (message) => {
      this._patch(replaceById(message));
    });
  }

  deleteMessage(id: string): Promise<boolean> {
    return this._mutation.succeeded(this._contactRepository.deleteMessage(id), () =>
      this._patch(withoutId(id)),
    );
  }

  /**
   * Like `patchResource()`, but also applies the change while the list reloads: the reload started
   * before the write and would bring the old state back, `update` cancels it.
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
