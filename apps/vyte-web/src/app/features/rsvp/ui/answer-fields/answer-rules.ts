import { Signal } from '@angular/core';
import { max, maxLength, min, required, SchemaPathTree } from '@angular/forms/signals';
import { I18nService } from '@core/i18n/i18n.service';
import { GUEST_MESSAGE_MAX_LENGTH, RsvpAnswer } from '../../model/invitation';

/** The answer as the form holds it, the two steppers apart. */
export interface AnswerModel {
  response: RsvpAnswer['response'] | null;
  adults: number;
  children: number;
  message: string;
}

export const emptyAnswer = (): AnswerModel => ({
  response: null,
  adults: 0,
  children: 0,
  message: '',
});

/** What the guest answers, `undefined` until they chose whether they come. */
export function toRsvpAnswer({
  response,
  adults,
  children,
  message,
}: AnswerModel): RsvpAnswer | undefined {
  return response
    ? { response, companions: adults + children, childCompanions: children, message }
    : undefined;
}

/** Rules of the fields in `AnswerFields`. Adults and children share the allowance. */
export function answerRules(
  path: SchemaPathTree<AnswerModel>,
  i18n: I18nService,
  maxCompanions: Signal<number>,
): void {
  required(path.response, { message: () => i18n.translate('rsvp.form.responseRequired') });
  min(path.adults, 0);
  max(path.adults, ({ valueOf }) => maxCompanions() - valueOf(path.children));
  min(path.children, 0);
  max(path.children, ({ valueOf }) => maxCompanions() - valueOf(path.adults));
  maxLength(path.message, GUEST_MESSAGE_MAX_LENGTH, {
    message: () => i18n.translate('rsvp.form.messageTooLong', { max: GUEST_MESSAGE_MAX_LENGTH }),
  });
}
