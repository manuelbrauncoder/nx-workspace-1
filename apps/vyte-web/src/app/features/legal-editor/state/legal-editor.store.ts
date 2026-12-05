import { inject, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LegalRepository } from '@api/legal/legal.repository';
import { Localized } from '@core/i18n/localized';
import { asyncState } from '@core/state/async-state';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { LegalPageName } from '../model/legal';

/**
 * State of the editor of the legal pages. Provided in the feature routes, so it lives as long as
 * the feature. Holds every page in every language, as the form edits both at once.
 */
@Service({ autoProvided: false })
export class LegalEditorStore {
  private readonly _legalRepository = inject(LegalRepository);

  private readonly _pages = rxResource({ stream: () => this._legalRepository.getAll() });
  private readonly _mutation = mutation();

  readonly pages = valueOr(this._pages, undefined);
  readonly pagesState = asyncState(this._pages);

  /** State of the most recent save. */
  readonly mutationState = this._mutation.state;

  reload(): void {
    this._pages.reload();
  }

  /** Replaces both languages of the page; the backend creates a page that does not exist yet. */
  save(name: LegalPageName, html: Localized<string>): Promise<boolean> {
    return this._mutation.succeeded(this._legalRepository.update(name, html), (page) =>
      patchResource(this._pages, (pages) => pages && { ...pages, [name]: page }),
    );
  }

  /** Drops the failure of an earlier save, e.g. when another page is opened. */
  resetMutations(): void {
    this._mutation.reset();
  }
}
