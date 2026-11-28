import { Component } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { UiButton } from '@shared/ui/button/button';
import { UiDialog, UiDialogFooter } from '@shared/ui/dialog/dialog';
import { injectUiDialogRef } from '@shared/ui/dialog/dialog-ref';

/** Take the screenshot out of the project only, or delete its file from the library too. */
export type ScreenshotRemoval = 'remove' | 'delete';

/** Asks what removing a screenshot means. Closes without a result to keep it. */
@Component({
  selector: 'app-screenshot-remove-dialog',
  imports: [TranslatePipe, UiButton, UiDialog, UiDialogFooter],
  templateUrl: './screenshot-remove-dialog.html',
  styleUrl: './screenshot-remove-dialog.scss',
})
export class ScreenshotRemoveDialog {
  private readonly _dialogRef = injectUiDialogRef<ScreenshotRemoval>();
}
