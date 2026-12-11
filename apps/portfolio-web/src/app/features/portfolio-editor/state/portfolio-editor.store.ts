import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MediaApi } from '@api/media/media.api';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { PortfolioSectionName, PortfolioSections } from '../model/portfolio';

/**
 * State of the editor. Provided in the feature routes, so it lives as long as the feature.
 * Holds the content in every language, as the forms edit both at once.
 */
@Service({ autoProvided: false })
export class PortfolioEditorStore {
  private readonly _portfolioApi = inject(PortfolioApi);
  private readonly _mediaApi = inject(MediaApi);

  private readonly _content = rxResource({ stream: () => this._portfolioApi.get() });

  private readonly _mutationState = signal<AsyncState>(idle());
  // Screenshots are deleted after a save, so a failed deletion must not look like a failed save.
  private readonly _deleteMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly portfolio = computed(() =>
    this._content.hasValue() ? this._content.value() : undefined,
  );
  readonly portfolioState = asyncState(this._content);

  /** State of the most recent save. */
  readonly mutationState = this._mutationState.asReadonly();
  /** State of the most recent deletion of an image. */
  readonly deleteMutationState = this._deleteMutationState.asReadonly();

  reload(): void {
    this._content.reload();
  }

  /** Creates the section if it does not exist yet, otherwise replaces it. */
  async save<K extends PortfolioSectionName>(
    name: K,
    value: PortfolioSections[K],
  ): Promise<boolean> {
    const exists = this.portfolio()?.[name] !== undefined;
    const request = exists
      ? this._portfolioApi.update(name, value)
      : this._portfolioApi.create(name, value);

    this._mutationState.set(loading());
    try {
      const saved = await firstValueFrom(request);
      this._content.update((portfolio) => portfolio && { ...portfolio, [name]: saved });
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Drops the failure of an earlier save, e.g. when another section is opened. */
  resetMutations(): void {
    this._mutationState.set(idle());
    this._deleteMutationState.set(idle());
  }

  /** Deletes an image from the library, e.g. a screenshot that was removed from its project. */
  async deleteMedia(id: string): Promise<boolean> {
    this._deleteMutationState.set(loading());
    try {
      await firstValueFrom(this._mediaApi.delete(id));
      this._deleteMutationState.set(success());
      return true;
    } catch (error) {
      this._deleteMutationState.set(failed(toFailure(error)));
      return false;
    }
  }
}
