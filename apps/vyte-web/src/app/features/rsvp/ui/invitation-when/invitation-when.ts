import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { InvitationEvent } from '../../model/invitation';
import { invitationTime } from '../../model/invitation-time';

/** Date, time and place of an event as chips, then the address with map and calendar link. */
@Component({
  selector: 'app-invitation-when',
  imports: [TranslatePipe],
  styleUrl: './invitation-when.scss',
  templateUrl: './invitation-when.html',
})
export class InvitationWhen {
  readonly event = input.required<InvitationEvent>();
  /** Address of the event as a calendar file. */
  readonly calendarUrl = input<string>();

  private readonly _i18n = inject(I18nService);

  private readonly _time = computed(() => invitationTime(this.event(), this._i18n.locale()));

  /** A search on OpenStreetMap. Nothing is loaded from there until the link is followed. */
  private readonly _mapUrl = computed(() => {
    const { address } = this.event();
    return address
      ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`
      : undefined;
  });
}
