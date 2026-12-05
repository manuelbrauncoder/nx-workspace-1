import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MediaRepository } from '@api/media/media.repository';
import { PortfolioRepository } from '@api/portfolio/portfolio.repository';
import { asyncState } from '@core/state/async-state';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { map } from 'rxjs';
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

  private readonly _mutation = mutation();
  // Uploads run while a form is open, so a failed upload must not look like a failed save.
  private readonly _uploadMutation = mutation();
  private readonly _deleteMutation = mutation();

  // Reading `value()` of a failed resource throws, hence the `hasValue()` guards.
  readonly portfolio = computed(() =>
    this._content.hasValue() ? this._content.value() : undefined,
  );
  readonly state = asyncState(this._content);

  readonly media = computed(() => (this._media.hasValue() ? this._media.value() : []));
  readonly mediaState = asyncState(this._media);

  /** State of the most recent save. */
  readonly mutationState = this._mutation.state;
  /** State of the most recent upload. */
  readonly uploadState = this._uploadMutation.state;
  /** State of the most recent deletion of an image. */
  readonly deleteState = this._deleteMutation.state;

  reload(): void {
    this._content.reload();
  }

  /** Creates the section if it does not exist yet, otherwise replaces it. */
  async save<K extends PortfolioSectionName>(
    name: K,
    value: PortfolioSections[K],
  ): Promise<boolean> {
    const exists = this.portfolio()?.[name] !== undefined;
    const saved = await this._mutation.run(
      exists
        ? this._portfolioRepository.update(name, value)
        : this._portfolioRepository.create(name, value),
    );
    if (saved) {
      patchResource(this._content, (portfolio) => portfolio && { ...portfolio, [name]: saved });
    }
    return saved !== undefined;
  }

  /** Drops the failure of an earlier save, e.g. when another section is opened. */
  resetMutation(): void {
    this._mutation.reset();
    this._uploadMutation.reset();
    this._deleteMutation.reset();
  }

  /** Loads the library, or loads it again when it is opened once more. */
  loadMedia(): void {
    if (this._mediaRequested()) {
      this._media.reload();
    } else {
      this._mediaRequested.set(true);
    }
  }

  async upload(file: File): Promise<Media | undefined> {
    const media = await this._uploadMutation.run(this._mediaRepository.upload(file));
    if (media && this._mediaRequested()) {
      patchResource(this._media, (existing) => [media, ...existing]);
    }
    return media;
  }

  async deleteMedia(id: string): Promise<boolean> {
    const deleted = await this._deleteMutation.run(
      this._mediaRepository.delete(id).pipe(map(() => true)),
    );
    if (deleted && this._mediaRequested()) {
      patchResource(this._media, (existing) => existing.filter((media) => media.id !== id));
    }
    return deleted !== undefined;
  }
}
