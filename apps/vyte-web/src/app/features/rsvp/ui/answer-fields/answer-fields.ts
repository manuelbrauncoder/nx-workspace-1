import { Component, computed, inject, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import {
  FormRadioGroup,
  FormRadioOption,
} from '@shared/form-controls/form-radio-group/form-radio-group';
import { FormStepper } from '@shared/form-controls/form-stepper/form-stepper';
import { FormTextarea } from '@shared/form-controls/form-textarea/form-textarea';
import { RsvpAnswer } from '../../model/invitation';
import { AnswerModel } from './answer-rules';

/**
 * The fields of an answer: whether the guest comes, whom they bring and a message. The page owns
 * the form and applies `answerRules()` to it.
 */
@Component({
  selector: 'app-answer-fields',
  imports: [FormField, TranslatePipe, FormRadioGroup, FormStepper, FormTextarea],
  styleUrl: './answer-fields.scss',
  templateUrl: './answer-fields.html',
})
export class AnswerFields {
  readonly fields = input.required<FieldTree<AnswerModel>>();
  /** How many people the guest may bring. The steppers are hidden at 0. */
  readonly maxCompanions = input.required<number>();
  /** The hosts as one phrase, for the label of the message. */
  readonly hosts = input<string>();

  private readonly _i18n = inject(I18nService);

  /** Computed, so the labels follow the language. */
  private readonly _responses = computed<FormRadioOption<RsvpAnswer['response']>[]>(() => [
    { value: 'accepted', label: this._i18n.translate('rsvp.form.accepted') },
    { value: 'declined', label: this._i18n.translate('rsvp.form.declined') },
  ]);

  private readonly _bringsCompanions = computed(
    () => this.fields().response().value() === 'accepted' && this.maxCompanions() > 0,
  );
  /** What the two steppers leave of the allowance. */
  private readonly _companionsLeft = computed(
    () => this.maxCompanions() - this.fields().adults().value() - this.fields().children().value(),
  );
}
