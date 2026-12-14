import { _IdGenerator } from '@angular/cdk/a11y';
import {
  booleanAttribute,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  numberAttribute,
  output,
  viewChild,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { AppLanguage } from '@core/i18n/languages';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { FormControlErrors, visibleErrorMessages } from '../form-control-shell/form-control-errors';
import { FormControlShell } from '../form-control-shell/form-control-shell';

/** Multi-line text field for Signal Forms: `<app-form-textarea [formField]="form.content" label="Inhalt" />`. */
@Component({
  selector: 'app-form-textarea',
  imports: [FormControlShell, HlmTextareaImports],
  styleUrl: './form-textarea.scss',
  templateUrl: './form-textarea.html',
})
export class FormTextarea implements FormValueControl<string> {
  readonly value = model('');

  readonly label = input.required<string>();
  readonly description = input<string>();
  /**
   * Ids of descriptions outside the control that also explain it, e.g. the description of the
   * group the field is part of. Screen readers often skip a group's description on focus.
   */
  readonly descriptionIds = input<readonly string[]>([]);
  readonly placeholder = input<string>();
  readonly rows = input(4, { transform: numberAttribute });
  /**
   * Language of the text typed in, when it differs from the page, e.g. the English version of a
   * text. Sets `lang` on the input only, the label stays in the page language. A `placeholder` is
   * read in `contentLang` as well, so write it in that language or leave it out.
   */
  readonly contentLang = input<AppLanguage>();
  /** Monospace, spaces and line breaks stay as typed, e.g. for console output. */
  readonly monospace = input(false, { transform: booleanAttribute });
  /**
   * `off`: long lines do not wrap but scroll sideways, for text whose lines must stay whole,
   * e.g. ASCII art. Keep `soft` for sentences, they have to wrap on a narrow screen.
   */
  readonly wrap = input<'soft' | 'off'>('soft');

  // Bound by the `FormField` directive.
  readonly errors = input<FormControlErrors>([]);
  readonly touched = input(false);
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly required = input(false);
  readonly name = input('');
  readonly touch = output<void>();

  private readonly _id = inject(_IdGenerator).getId('form-textarea-');
  private readonly _errorMessages = computed(() =>
    visibleErrorMessages(this.errors(), this.touched()),
  );

  private readonly _control = viewChild.required<ElementRef<HTMLTextAreaElement>>('control');

  focus(options?: FocusOptions): void {
    this._control().nativeElement.focus(options);
  }
}
