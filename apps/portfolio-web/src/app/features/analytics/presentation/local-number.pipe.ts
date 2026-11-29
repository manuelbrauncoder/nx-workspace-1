import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';

/** A count with the digit grouping of the active language, e.g. "1.234" or "1,234". */
@Pipe({
  name: 'localNumber',
  // Reads the locale signal, so the template runs it again when the language changes.
  pure: false,
})
export class LocalNumberPipe implements PipeTransform {
  private readonly _i18n = inject(I18nService);
  private _locale: string | undefined;
  private _format: Intl.NumberFormat | undefined;

  transform(value: number): string {
    const locale = this._i18n.locale();
    if (locale !== this._locale || !this._format) {
      this._locale = locale;
      this._format = new Intl.NumberFormat(locale);
    }
    return this._format.format(value);
  }
}
