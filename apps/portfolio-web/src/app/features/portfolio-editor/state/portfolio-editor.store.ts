import { inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MediaRepository } from '@api/media/media.repository';
import { PortfolioRepository } from '@api/portfolio/portfolio.repository';
import { asyncState } from '@core/state/async-state';
import { prepend, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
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

  readonly portfolio = valueOr(this._content, undefined);
  readonly portfolioState = asyncState(this._content);

  readonly media = valueOr(this._media, []);
  readonly mediaState = asyncState(this._media);

  /** State of the most recent save. */
  readonly mutationState = this._mutation.state;
  /** State of the most recent upload. */
  readonly uploadMutationState = this._uploadMutation.state;
  /** State of the most recent deletion of an image. */
  readonly deleteMutationState = this._deleteMutation.state;

  reload(): void {
    this._content.reload();
  }

  /** Creates the section if it does not exist yet, otherwise replaces it. */
  save<K extends PortfolioSectionName>(name: K, value: PortfolioSections[K]): Promise<boolean> {
    const exists = this.portfolio()?.[name] !== undefined;
    const request = exists
      ? this._portfolioRepository.update(name, value)
      : this._portfolioRepository.create(name, value);
    return this._mutation.succeeded(request, (saved) =>
      patchResource(this._content, (portfolio) => portfolio && { ...portfolio, [name]: saved }),
    );
  }

  /** Drops the failure of an earlier save, e.g. when another section is opened. */
  resetMutations(): void {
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

  upload(file: File): Promise<Media | undefined> {
    return this._uploadMutation.run(this._mediaRepository.upload(file), (media) => {
      if (this._mediaRequested()) patchResource(this._media, prepend(media));
    });
  }

  deleteMedia(id: string): Promise<boolean> {
    return this._deleteMutation.succeeded(this._mediaRepository.delete(id), () => {
      if (this._mediaRequested()) patchResource(this._media, withoutId(id));
    });
  }
}
