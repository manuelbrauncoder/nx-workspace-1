import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AppConfigService } from '@core/config/app-config';
import { I18nService } from '@core/i18n/i18n.service';
import { formatLocalDate } from '@core/i18n/local-date';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { injectPageSeo } from '@core/seo/inject-page-seo';
import { AsyncContent } from '@shared/async-content/async-content';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { UiAlert } from '@shared/ui/alert/alert';
import { UiButton } from '@shared/ui/button/button';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { UiDialogService } from '@shared/ui/dialog/dialog.service';
import { UiEmpty } from '@shared/ui/empty/empty';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiListImports } from '@shared/ui/list/list';
import { UiText } from '@shared/ui/text/text';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { GuestGroup } from '../../model/guest';
import { filterByGroup, groupLinkUrl, sortGroups } from '../../model/guest-list';
import { GuestsStore } from '../../state/guests.store';
import { GuestGroupDialog, GuestGroupDialogData } from '../guest-group-dialog/guest-group-dialog';
import { GuestGroupRow } from '../guest-group-row/guest-group-row';
import { GuestQrDialog, GuestQrDialogData } from '../guest-qr-dialog/guest-qr-dialog';

/**
 * The guest groups of an event on `/events/:id/guests/groups`: creating and editing them, and
 * their shared links. A past event only shows them, a link can still be turned off.
 */
@Component({
  selector: 'app-guest-groups',
  imports: [
    RouterLink,
    TranslatePipe,
    AsyncContent,
    FailureAlert,
    UiAlert,
    UiButton,
    UiEmpty,
    UiIcon,
    UiListImports,
    UiText,
    GuestGroupRow,
  ],
  styleUrl: './guest-groups.scss',
  templateUrl: './guest-groups.html',
})
export class GuestGroups {
  /** Route parameter, bound through `withComponentInputBinding()`. */
  readonly id = input.required<string>();

  private readonly _store = inject(GuestsStore);
  private readonly _config = inject(AppConfigService);
  private readonly _i18n = inject(I18nService);
  private readonly _toast = inject(UiToastService);
  private readonly _dialog = inject(UiDialogService);
  private readonly _confirmDialog = inject(UiConfirmDialogService);
  private readonly _router = inject(Router);
  private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _injector = inject(Injector);

  private readonly _heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** Set in the browser only, the server cannot know whether the device shares. */
  private readonly _canShare = signal(false);

  private readonly _readonly = computed(() => this._store.event()?.past ?? false);

  /** The groups need the guests for their numbers, so both have to be there. */
  private readonly _state = computed(() => {
    const guests = this._store.guestsState();
    return guests.loadingState === 'success' ? this._store.groupsState() : guests;
  });

  private readonly _rows = computed(() =>
    sortGroups(this._store.groups(), this._i18n.locale()).map((group) => ({
      group,
      guestCount: filterByGroup(this._store.guests(), group.id).length,
    })),
  );

  constructor() {
    effect(() => this._store.select(this.id()));
    injectPageSeo(() => {
      const event = this._store.event();
      return (
        event && { title: this._i18n.translate('guestGroups.titleFor', { title: event.title }) }
      );
    });
    afterNextRender(() => this._canShare.set(typeof navigator.share === 'function'));
  }

  private _add(): void {
    void this._openDialog().then((group) => {
      if (group) {
        this._toast.success(this._i18n.translate('guestGroups.added', { name: group.name }));
        // The link of the new group is what the host wants next.
        this._focusCopy(group);
      }
    });
  }

  private _edit(group: GuestGroup): void {
    void this._openDialog(group).then((saved) => {
      if (saved) {
        this._toast.success(this._i18n.translate('guestGroups.saved', { name: saved.name }));
      }
    });
  }

  private async _openDialog(group?: GuestGroup): Promise<GuestGroup | undefined> {
    this._store.resetMutations();
    const saved = await this._dialog.open<GuestGroup, GuestGroupDialogData>(GuestGroupDialog, {
      data: {
        group,
        allDay: this._store.event()?.allDay ?? false,
        save: (draft) =>
          group ? this._store.updateGroup(group.id, draft) : this._store.createGroup(draft),
        state: this._store.groupMutationState,
      },
    }).closed;
    if (!saved) {
      // The dialog told its failure itself, the page must not repeat it once it is cancelled.
      this._store.resetMutations();
    }
    return saved;
  }

  private _showQr(group: GuestGroup): void {
    const url = this._link(group);
    if (url) {
      this._dialog.open<void, GuestQrDialogData>(GuestQrDialog, {
        data: { name: group.name, url, group: true },
        // its footer has "Schließen", a second button of the same name would only repeat it
        closeButton: false,
      });
    }
  }

  private _showGuests(group: GuestGroup): void {
    void this._router.navigate(['/events', this.id(), 'guests'], {
      queryParams: { group: group.id },
    });
  }

  private async _renew(group: GuestGroup): Promise<void> {
    const confirmed = await this._confirmDialog.confirm({
      heading: this._i18n.translate('guestGroups.renew.heading', { name: group.name }),
      description: this._i18n.translate('guestGroups.renew.description'),
      confirmLabel: this._i18n.translate('guestGroups.renew.confirm'),
    });
    if (confirmed && (await this._store.renewGroupToken(group.id))) {
      this._toast.success(this._i18n.translate('guestGroups.renew.done', { name: group.name }));
    }
  }

  private async _turnOn(group: GuestGroup): Promise<void> {
    // A second click would replace the link that was just created.
    if (this._store.groupMutationState().loadingState === 'loading') {
      return;
    }
    if (await this._store.renewGroupToken(group.id)) {
      this._toast.success(this._i18n.translate('guestGroups.turnedOn', { name: group.name }));
      // The button that held the focus made room for this one.
      this._focusCopy(group);
    }
  }

  private async _turnOff(group: GuestGroup): Promise<void> {
    const past = this._readonly();
    const confirmed = await this._confirmDialog.confirm({
      heading: this._i18n.translate('guestGroups.turnOff.heading', { name: group.name }),
      description: this._i18n.translate(
        past ? 'guestGroups.turnOff.descriptionPast' : 'guestGroups.turnOff.description',
      ),
      confirmLabel: this._i18n.translate('guestGroups.turnOff.confirm'),
      variant: 'destructive',
    });
    if (confirmed && (await this._store.deleteGroupToken(group.id))) {
      this._toast.success(this._i18n.translate('guestGroups.turnOff.done', { name: group.name }));
      if (past) {
        // The button that held the focus is gone.
        this._heading()?.nativeElement.focus();
      }
    }
  }

  private async _remove(group: GuestGroup): Promise<void> {
    const ownTime = group.startTime !== null && !this._store.event()?.allDay;
    const confirmed = await this._confirmDialog.confirm({
      heading: this._i18n.translate('guestGroups.delete.heading', { name: group.name }),
      description: this._i18n.translate(
        ownTime ? 'guestGroups.delete.descriptionTime' : 'guestGroups.delete.description',
      ),
      confirmLabel: this._i18n.translate('guestGroups.delete.confirm'),
      variant: 'destructive',
    });
    if (confirmed && (await this._store.deleteGroup(group.id))) {
      this._toast.success(this._i18n.translate('guestGroups.delete.done', { name: group.name }));
      // The row that held the focus is gone.
      this._heading()?.nativeElement.focus();
    }
  }

  private async _copy(group: GuestGroup): Promise<void> {
    const url = this._link(group);
    if (!url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this._toast.success(this._i18n.translate('guestGroups.copied', { name: group.name }));
    } catch {
      this._toast.error(this._i18n.translate('guestList.copyFailed'));
    }
  }

  private async _share(group: GuestGroup): Promise<void> {
    const event = this._store.event();
    const url = this._link(group);
    if (!event || !url) {
      return;
    }
    const date = formatLocalDate(event.startsAt, this._i18n.locale(), 'date', event.timeZone);
    try {
      await navigator.share({
        title: event.title,
        text: this._i18n.translate('guestList.shareText', { title: event.title, date }),
        url,
      });
    } catch (error) {
      // Closing the share sheet is no failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this._toast.error(this._i18n.translate('guestList.shareFailed'));
      }
    }
  }

  private _link(group: GuestGroup): string | undefined {
    return group.token ? groupLinkUrl(this._config.siteUrl, group.token) : undefined;
  }

  /** After a dialog is gone and has given the focus back. */
  private _focusCopy(group: GuestGroup): void {
    const selector = `[data-group="${group.id}"] .guest-group-row__copy`;
    afterNextRender(
      () =>
        setTimeout(() => this._host.nativeElement.querySelector<HTMLElement>(selector)?.focus()),
      { injector: this._injector },
    );
  }
}
