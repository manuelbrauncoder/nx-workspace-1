import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LegalRepository } from '@api/legal/legal.repository';
import { toFailure } from '@core/failure/to-failure';
import { Localized } from '@core/i18n/localized';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { LegalPageName } from '../model/legal';

/**
 * State of the editor of the legal pages. Provided in the feature routes, so it lives as long as
 * the feature. Holds every page in every language, as the form edits both at once.
 */
@Service({ autoProvided: false })
export class LegalEditorStore {
  private readonly _legalRepository = inject(LegalRepository);

  private readonly _pages = rxResource({ stream: () => this._legalRepository.getAll() });
  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly pages = computed(() => (this._pages.hasValue() ? this._pages.value() : undefined));
  readonly pagesState = asyncState(this._pages);

  /** State of the most recent save. */
  readonly mutationState = this._mutationState.asReadonly();

  reload(): void {
    this._pages.reload();
  }

  /** Replaces both languages of the page; the backend creates a page that does not exist yet. */
  async save(name: LegalPageName, html: Localized<string>): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      const page = await firstValueFrom(this._legalRepository.update(name, html));
      this._pages.update((pages) => pages && { ...pages, [name]: page });
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Drops the failure of an earlier save, e.g. when another page is opened. */
  resetMutations(): void {
    this._mutationState.set(idle());
  }
}
