import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LegalRepository } from '@api/legal/legal.repository';
import { I18nService } from '@core/i18n/i18n.service';
import { asyncState } from '@core/state/async-state';
import { LegalPageName } from '../model/legal';

/**
 * The legal page that is open, in the active language. Switching the language loads the page
 * again. Provided in the feature routes.
 */
@Service({ autoProvided: false })
export class LegalStore {
  private readonly _legalRepository = inject(LegalRepository);
  private readonly _i18n = inject(I18nService);

  /** Nothing is requested before a page opens. */
  private readonly _page = signal<LegalPageName | undefined>(undefined);
  private readonly _content = rxResource({
    params: () => {
      const name = this._page();
      return name && { name, language: this._i18n.language() };
    },
    stream: ({ params }) => this._legalRepository.getHtml(params.name, params.language),
  });

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly html = computed(() => (this._content.hasValue() ? this._content.value() : ''));
  readonly htmlState = asyncState(this._content);

  select(name: LegalPageName): void {
    this._page.set(name);
  }

  reload(): void {
    this._content.reload();
  }
}
