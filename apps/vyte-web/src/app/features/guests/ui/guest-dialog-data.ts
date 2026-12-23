import { Signal } from '@angular/core';
import { AsyncState } from '@core/state/async-state';
import { FormSelectOption } from '@shared/form-controls/form-select/form-select';
import { GuestGroup } from '../model/guest';
import { NO_GROUP } from '../model/guest-list';

/**
 * What the page hands a dialog of the guest list: how to save and the state of that save. The
 * dialog stays open while saving, shows a failure itself and closes with the result.
 */
export interface GuestDialogData<TValue, TResult> {
  save: (value: TValue) => Promise<TResult | undefined>;
  state: Signal<AsyncState>;
}

/** The choices of the group field: no group, then the groups in the given order. */
export function groupOptions(
  groups: readonly GuestGroup[],
  noGroup: string,
): FormSelectOption<string>[] {
  return [
    { value: NO_GROUP, label: noGroup },
    ...groups.map(({ id, name }) => ({ value: id, label: name })),
  ];
}
