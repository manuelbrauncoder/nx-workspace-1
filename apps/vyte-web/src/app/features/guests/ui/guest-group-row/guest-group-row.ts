import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { UiButton } from '@shared/ui/button/button';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiMenuImports } from '@shared/ui/menu/menu';
import { UiText } from '@shared/ui/text/text';
import { GuestGroup } from '../../model/guest';

/**
 * One group as a row: name, how many guests it has, its limit and start time, and the state of its
 * link. Copying the link (or turning it on) sits on the row, everything else in a menu.
 */
@Component({
  selector: 'app-guest-group-row',
  imports: [TranslatePipe, UiButton, UiIcon, UiMenuImports, UiText],
  styleUrl: './guest-group-row.scss',
  templateUrl: './guest-group-row.html',
  host: {
    '[attr.data-group]': 'group().id',
  },
})
export class GuestGroupRow {
  readonly group = input.required<GuestGroup>();
  /** Guests in the group, whoever put them there. */
  readonly guestCount = input.required<number>();
  /** An all-day event has no times, the one of the group then does not count. */
  readonly allDay = input(false, { transform: booleanAttribute });
  /** After the event only turning the link off is left. */
  readonly readonly = input(false, { transform: booleanAttribute });
  /** The device can share a link (Web Share API). */
  readonly canShare = input(false, { transform: booleanAttribute });

  readonly copyLink = output<void>();
  readonly shareLink = output<void>();
  readonly showQr = output<void>();
  readonly showGuests = output<void>();
  readonly edit = output<void>();
  readonly renewLink = output<void>();
  readonly turnOffLink = output<void>();
  readonly turnOnLink = output<void>();
  readonly remove = output<void>();

  private readonly _guestsKey = computed(() =>
    this.group().maxGuests !== null
      ? 'guestGroups.row.guestsOf'
      : this.guestCount() === 1
        ? 'guestGroups.row.guestsOne'
        : 'guestGroups.row.guests',
  );

  private readonly _allowanceKey = computed(() => {
    const max = this.group().maxCompanions;
    return max === 0
      ? 'guestGroups.row.allowanceNone'
      : max === 1
        ? 'guestGroups.row.allowanceOne'
        : 'guestGroups.row.allowance';
  });

  private readonly _full = computed(() => {
    const max = this.group().maxGuests;
    return max !== null && this.guestCount() >= max;
  });
}
