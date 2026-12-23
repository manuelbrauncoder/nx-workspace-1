import { Component } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { UiButton } from '@shared/ui/button/button';
import { UiDialog, UiDialogFooter } from '@shared/ui/dialog/dialog';
import { injectUiDialogData, injectUiDialogRef } from '@shared/ui/dialog/dialog-ref';
import { UiQrCode } from '@shared/ui/qr-code/qr-code';

export interface GuestQrDialogData {
  name: string;
  /** The personal link of the guest, or the shared one of the group. */
  url: string;
  /** `name` is a group, whose link many people scan. */
  group?: boolean;
}

/**
 * The personal link of a guest as a large QR code, to show on the phone when the host meets
 * them: they scan it and land on their invitation. Also for the shared link of a group.
 */
@Component({
  selector: 'app-guest-qr-dialog',
  imports: [TranslatePipe, UiButton, UiDialog, UiDialogFooter, UiQrCode],
  styleUrl: './guest-qr-dialog.scss',
  templateUrl: './guest-qr-dialog.html',
})
export class GuestQrDialog {
  private readonly _dialogRef = injectUiDialogRef();
  private readonly _data = injectUiDialogData<GuestQrDialogData>();

  private readonly _keys = this._data.group
    ? ({
        heading: 'guestList.qr.groupHeading',
        description: 'guestList.qr.groupDescription',
        label: 'guestList.qr.groupLabel',
      } as const)
    : ({
        heading: 'guestList.qr.heading',
        description: 'guestList.qr.description',
        label: 'guestList.qr.label',
      } as const);
}
