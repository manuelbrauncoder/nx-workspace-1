import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MediaRepository } from '@api/media/media.repository';
import { PortfolioRepository } from '@api/portfolio/portfolio.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom } from 'rxjs';
import { Media, PortfolioSectionName, PortfolioSections } from '../model/portfolio';

/**
 * State of the editor. Provided in the feature routes, so it lives as long as the feature.
 * Holds the content in every language, as the forms edit both at once.
 */
@Service({ autoProvided: false })
export class PortfolioEditorStore {
  private readonly _portfolioRepository = inject(PortfolioRepository);
  private readonly _mediaRepository = inject(MediaRepository);

  private readonly _content = rxResource({ stream: () => this._portfolioRepository.get() });

  /** The library is only loaded once someone opens it. */
  private readonly _mediaRequested = signal(false);
  private readonly _media = rxResource({
    params: () => this._mediaRequested() || undefined,
    stream: () => this._mediaRepository.getAll(),
    defaultValue: [] as Media[],
  });

  private readonly _mutationState = signal<AsyncState>(idle());
  // Uploads run while a form is open, so a failed upload must not look like a failed save.
  private readonly _uploadMutationState = signal<AsyncState>(idle());
  private readonly _deleteMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly portfolio = computed(() =>
    this._content.hasValue() ? this._content.value() : undefined,
  );
  readonly portfolioState = asyncState(this._content);

  readonly media = computed(() => (this._media.hasValue() ? this._media.value() : []));
  readonly mediaState = asyncState(this._media);

  /** State of the most recent save. */
  readonly mutationState = this._mutationState.asReadonly();
  /** State of the most recent upload. */
  readonly uploadMutationState = this._uploadMutationState.asReadonly();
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
      ? this._portfolioRepository.update(name, value)
      : this._portfolioRepository.create(name, value);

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
    this._uploadMutationState.set(idle());
    this._deleteMutationState.set(idle());
  }

  /** Loads the library, or loads it again when it is opened once more. */
  loadMedia(): void {
    if (this._mediaRequested()) {
      this._media.reload();
    } else {
      this._mediaRequested.set(true);
    }
  }

  /** A new image goes to the top of the library, if the library is loaded. */
  async upload(file: File): Promise<Media | undefined> {
    this._uploadMutationState.set(loading());
    try {
      const media = await firstValueFrom(this._mediaRepository.upload(file));
      if (this._mediaRequested()) {
        this._media.update((existing) => [media, ...existing]);
      }
      this._uploadMutationState.set(success());
      return media;
    } catch (error) {
      this._uploadMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async deleteMedia(id: string): Promise<boolean> {
    this._deleteMutationState.set(loading());
    try {
      await firstValueFrom(this._mediaRepository.delete(id));
      if (this._mediaRequested()) {
        this._media.update((existing) => existing.filter((media) => media.id !== id));
      }
      this._deleteMutationState.set(success());
      return true;
    } catch (error) {
      this._deleteMutationState.set(failed(toFailure(error)));
      return false;
    }
  }
}
