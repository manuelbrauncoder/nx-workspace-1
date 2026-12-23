import { Component, computed, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  max,
  maxLength,
  min,
  pattern,
  required,
  validate,
} from '@angular/forms/signals';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { FormStepper } from '@shared/form-controls/form-stepper/form-stepper';
import { FormText } from '@shared/form-controls/form-text/form-text';
import { UiButton } from '@shared/ui/button/button';
import { UiDialog, UiDialogFooter } from '@shared/ui/dialog/dialog';
import { injectUiDialogData, injectUiDialogRef } from '@shared/ui/dialog/dialog-ref';
import { UiText } from '@shared/ui/text/text';
import {
  EVENT_GUEST_GROUPS_MAX,
  EVENT_GUESTS_MAX,
  GUEST_COMPANIONS_MAX,
  GUEST_GROUP_NAME_MAX_LENGTH,
  GuestGroup,
  GuestGroupDraft,
} from '../../model/guest';
import { GuestDialogData } from '../guest-dialog-data';

/** Without `group` the dialog creates one, with it the dialog edits that group. */
export interface GuestGroupDialogData extends GuestDialogData<GuestGroupDraft, GuestGroup> {
  group?: GuestGroup;
  /** An all-day event has no times, so the dialog says why the field is missing. */
  allDay: boolean;
}

/** The limit as typed: empty = none, `undefined` = no valid number. */
function toMaxGuests(text: string): number | null | undefined {
  const value = text.trim();
  if (value === '') {
    return null;
  }
  const count = /^\d+$/.test(value) ? Number(value) : 0;
  return count >= 1 && count <= EVENT_GUESTS_MAX ? count : undefined;
}

/** Name, allowance, start time and limit of a group. Closes with the saved group. */
@Component({
  selector: 'app-guest-group-dialog',
  imports: [
    FormField,
    FormRoot,
    TranslatePipe,
    FailureAlert,
    FormStepper,
    FormText,
    UiButton,
    UiDialog,
    UiDialogFooter,
    UiText,
  ],
  styleUrl: './guest-group-dialog.scss',
  templateUrl: './guest-group-dialog.html',
})
export class GuestGroupDialog {
  private readonly _dialogRef = injectUiDialogRef<GuestGroup>();
  private readonly _data = injectUiDialogData<GuestGroupDialogData>();
  private readonly _i18n = inject(I18nService);

  private readonly _group = this._data.group;
  private readonly _saving = computed(() => this._data.state().loadingState === 'loading');
  private readonly _failure = computed(() => this._data.state().failure);
  private readonly _failureMessage = computed(() => {
    switch (this._failure()?.kind) {
      case 'conflict':
        return this._i18n.translate('guestGroups.form.conflict', { max: EVENT_GUEST_GROUPS_MAX });
      case 'bad-request':
        // The form checks everything else itself.
        return this._data.allDay ? undefined : this._i18n.translate('guestGroups.form.badRequest');
      default:
        return undefined;
    }
  });

  private readonly _model = signal({
    name: this._group?.name ?? '',
    maxCompanions: this._group?.maxCompanions ?? 0,
    startTime: this._group?.startTime ?? '',
    maxGuests: this._group?.maxGuests?.toString() ?? '',
  });

  private readonly _groupForm = form(
    this._model,
    (path) => {
      const t = this._i18n;
      required(path.name, { message: () => t.translate('guestGroups.form.nameRequired') });
      pattern(path.name, /\S/, { message: () => t.translate('guestGroups.form.nameBlank') });
      maxLength(path.name, GUEST_GROUP_NAME_MAX_LENGTH, {
        message: () =>
          t.translate('guestGroups.form.nameTooLong', { max: GUEST_GROUP_NAME_MAX_LENGTH }),
      });
      // Bounds of the stepper.
      min(path.maxCompanions, 0);
      max(path.maxCompanions, GUEST_COMPANIONS_MAX);
      validate(path.maxGuests, ({ value }) =>
        toMaxGuests(value()) === undefined
          ? {
              kind: 'maxGuests',
              message: t.translate('guestGroups.form.maxGuestsInvalid', { max: EVENT_GUESTS_MAX }),
            }
          : undefined,
      );
    },
    {
      submission: {
        action: () => this._save(),
        onInvalid: () => this._groupForm().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  private async _save(): Promise<void> {
    const { name, maxCompanions, startTime, maxGuests } = this._model();
    const group = await this._data.save({
      name,
      maxCompanions,
      // Without its field (all-day) the time stays as it was.
      startTime: startTime || null,
      maxGuests: toMaxGuests(maxGuests) ?? null,
    });
    if (group) {
      this._dialogRef.close(group);
    }
  }
}
