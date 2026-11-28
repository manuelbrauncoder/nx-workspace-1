import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { AuthStore } from '@features/auth/public-api';
import { AsyncContent } from '@shared/async-content/async-content';
import { UiButton } from '@shared/ui/button/button';
import { UiEmpty } from '@shared/ui/empty/empty';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiListImports } from '@shared/ui/list/list';
import { UiText } from '@shared/ui/text/text';
import { EventsStore } from '../../application/events.store';
import { EventRow } from '../event-row/event-row';

/** The events of the signed-in user on `/events`, upcoming ones first. */
@Component({
  selector: 'app-events-list',
  imports: [
    RouterLink,
    TranslatePipe,
    AsyncContent,
    UiButton,
    UiEmpty,
    UiIcon,
    UiListImports,
    UiText,
    EventRow,
  ],
  styleUrl: './events-list.scss',
  templateUrl: './events-list.html',
})
export class EventsList {
  private readonly _store = inject(EventsStore);
  private readonly _auth = inject(AuthStore);

  private readonly _loaded = computed(() => this._store.listState().loadingState === 'success');
  /**
   * A demo account creates one event, so it gets the button only once the list says it has none.
   * Decided before the list is there, so the button cannot vanish under the focus.
   */
  private readonly _canCreate = computed(
    () => !this._auth.isDemo() || (this._loaded() && this._store.isEmpty()),
  );
  private readonly _demoLimitReached = computed(
    () => this._auth.isDemo() && this._loaded() && !this._store.isEmpty(),
  );

  constructor() {
    this._store.loadList();
  }
}
