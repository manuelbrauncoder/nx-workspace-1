import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MediaApi } from '@api/media/media.api';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { SeoApi } from '@api/seo/seo.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom, forkJoin, map } from 'rxjs';
import { Media } from '../model/media';
import { MediaUsage, mediaUsages } from '../model/media-usage';

/**
 * The uploaded images. App-wide (`@Service()`), because the image field of several editors
 * (start page, SEO) uploads and picks from the same library. Nothing is loaded before someone
 * asks for it.
 */
@Service()
export class MediaStore {
  private readonly _mediaApi = inject(MediaApi);
  private readonly _portfolioApi = inject(PortfolioApi);
  private readonly _seoApi = inject(SeoApi);

  private readonly _mediaRequested = signal(false);
  private readonly _media = rxResource({
    params: () => this._mediaRequested() || undefined,
    stream: () => this._mediaApi.getAll(),
    defaultValue: [] as Media[],
  });

  /** Where each image is used, read from the content that points to images. */
  private readonly _usagesRequested = signal(false);
  private readonly _usages = rxResource({
    params: () => this._usagesRequested() || undefined,
    stream: () =>
      forkJoin([this._portfolioApi.get(), this._seoApi.get()]).pipe(
        map(([portfolio, seo]) => mediaUsages(portfolio, seo)),
      ),
  });

  // Uploads run while a form is open, so a failed upload must not look like a failed save.
  private readonly _uploadMutationState = signal<AsyncState>(idle());
  private readonly _deleteMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly media = computed(() => (this._media.hasValue() ? this._media.value() : []));
  readonly mediaState = asyncState(this._media);

  /** Places that show each image, by media id. `undefined` until loaded. */
  readonly usages = computed<ReadonlyMap<string, MediaUsage[]> | undefined>(() =>
    this._usages.hasValue() ? this._usages.value() : undefined,
  );
  readonly usagesState = asyncState(this._usages);

  /** State of the most recent upload. */
  readonly uploadMutationState = this._uploadMutationState.asReadonly();
  /** State of the most recent deletion of an image. */
  readonly deleteMutationState = this._deleteMutationState.asReadonly();

  /** Loads the library, or loads it again when it is opened once more. */
  loadMedia(): void {
    if (this._mediaRequested()) {
      this._media.reload();
    } else {
      this._mediaRequested.set(true);
    }
  }

  /** Loads where the images are used, or loads it again: the content may have changed since. */
  loadUsages(): void {
    if (this._usagesRequested()) {
      this._usages.reload();
    } else {
      this._usagesRequested.set(true);
    }
  }

  /** Drops the failures of earlier uploads and deletions, e.g. when another page is opened. */
  resetMutations(): void {
    this._uploadMutationState.set(idle());
    this._deleteMutationState.set(idle());
  }

  /** A new image goes to the top of the library, if the library is loaded. */
  async upload(file: File): Promise<Media | undefined> {
    this._uploadMutationState.set(loading());
    try {
      const media = await firstValueFrom(this._mediaApi.upload(file));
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
      await firstValueFrom(this._mediaApi.delete(id));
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
