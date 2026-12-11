import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { SeoApi } from '@api/seo/seo.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { SeoSettings } from '../model/seo';

/**
 * State of the SEO editor. Provided in the feature routes, so it lives as long as the feature.
 * Holds the settings in every language, as the form edits both at once.
 */
@Service({ autoProvided: false })
export class SeoEditorStore {
  private readonly _seoApi = inject(SeoApi);

  private readonly _seo = rxResource({ stream: () => this._seoApi.get() });
  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  /** The stored settings, `undefined` until they are loaded or while none are saved. */
  readonly seo = computed(() => (this._seo.hasValue() ? this._seo.value() : undefined));
  readonly seoState = asyncState(this._seo);

  /** State of the most recent save. */
  readonly mutationState = this._mutationState.asReadonly();

  reload(): void {
    this._seo.reload();
  }

  /** Replaces the settings as a whole; the backend creates them on the first save. */
  async save(settings: SeoSettings): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      const seo = await firstValueFrom(this._seoApi.update(settings));
      this._seo.set(seo);
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Drops the failure of an earlier save. */
  resetMutations(): void {
    this._mutationState.set(idle());
  }
}
