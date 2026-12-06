import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LocalDatePipe } from '@core/i18n/local-date.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { success } from '@core/state/async-state';
import { AsyncContent } from '@shared/async-content/async-content';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { FormFiles } from '@shared/form-controls/form-files/form-files';
import { UiBadge } from '@shared/ui/badge/badge';
import { UiBreadcrumb, UiBreadcrumbItem } from '@shared/ui/breadcrumb/breadcrumb';
import { UiButton } from '@shared/ui/button/button';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { UiEmpty } from '@shared/ui/empty/empty';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiText } from '@shared/ui/text/text';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { mediaUsages } from '../../model/media-usage';
import { Media, MEDIA_MAX_BYTES, MEDIA_TYPES } from '../../model/portfolio';
import { PortfolioEditorStore } from '../../state/portfolio-editor.store';
import { EDITOR_PATH } from '../section-form/section-save';

/** How many files one selection holds at most. */
const MAX_SELECTION = 20;

/**
 * The image library on `/admin/portfolio/media`: every upload with the places that show it,
 * several new images at once, and deleting the ones the start page does not use.
 */
@Component({
  selector: 'app-media-library',
  imports: [
    LocalDatePipe,
    TranslatePipe,
    AsyncContent,
    FailureAlert,
    FormFiles,
    UiBadge,
    UiBreadcrumb,
    UiButton,
    UiEmpty,
    UiIcon,
    UiText,
  ],
  styleUrl: './media-library.scss',
  templateUrl: './media-library.html',
})
export class MediaLibrary {
  private readonly _store = inject(PortfolioEditorStore);
  private readonly _i18n = inject(I18nService);
  private readonly _confirmDialog = inject(UiConfirmDialogService);
  private readonly _toast = inject(UiToastService);

  private readonly _breadcrumb: UiBreadcrumbItem[] = [
    { labelKey: 'admin.areas.hub', path: '/admin' },
    { labelKey: 'admin.areas.portfolio', path: EDITOR_PATH },
    { labelKey: 'mediaLibrary.title' },
  ];
  private readonly _accept = MEDIA_TYPES;
  private readonly _maxBytes = MEDIA_MAX_BYTES;
  private readonly _maxMegabytes = MEDIA_MAX_BYTES / (1024 * 1024);
  private readonly _maxSelection = MAX_SELECTION;

  private readonly _libraryHeading = viewChild.required<ElementRef<HTMLElement>>('libraryHeading');

  private readonly _files = signal<File[]>([]);
  private readonly _uploading = signal(false);
  /** The image whose deletion is running. */
  private readonly _deletingId = signal<string | undefined>(undefined);

  /** Without the content it is unknown which images are used, so both have to be there. */
  private readonly _state = computed(() => {
    const states = [this._store.portfolioState(), this._store.mediaState()];
    return (
      states.find((state) => state.loadingState === 'failure') ??
      states.find((state) => state.loadingState === 'loading') ??
      success()
    );
  });

  private readonly _items = computed(() => {
    const portfolio = this._store.portfolio();
    const usages = portfolio ? mediaUsages(portfolio) : undefined;
    const all = this._store.media();
    return all.map((media, index) => ({
      media,
      // Counted from the oldest, so an upload does not rename the others. The newest comes first.
      number: all.length - index,
      usages: usages?.get(media.id) ?? [],
    }));
  });

  constructor() {
    // A failure from another page does not belong here.
    this._store.resetMutations();
    this._store.loadMedia();
  }

  private _retry(): void {
    this._store.reload();
    this._store.loadMedia();
  }

  /**
   * One request per file, one after the other, as the backend takes a single image. A file that
   * failed stays selected, so it can be sent again.
   */
  private async _upload(): Promise<void> {
    const files = this._files();
    this._uploading.set(true);
    let count = 0;
    for (const file of files) {
      if (!(await this._store.upload(file))) {
        // Stops here: after a lost connection or session the others would fail as well.
        break;
      }
      count++;
      this._files.update((selected) => selected.filter((candidate) => candidate !== file));
    }
    this._uploading.set(false);
    if (count > 0) {
      this._toast.success(this._i18n.translate('mediaLibrary.upload.done', { count }));
    }
    // With nothing left selected the button turns off and would drop the focus.
    if (this._files().length === 0) {
      this._libraryHeading().nativeElement.focus();
    }
  }

  private async _delete(media: Media, number: number): Promise<void> {
    const confirmed = await this._confirmDialog.confirm({
      heading: this._i18n.translate('mediaLibrary.delete.heading', { number }),
      description: this._i18n.translate('mediaLibrary.delete.description'),
      confirmLabel: this._i18n.translate('mediaLibrary.delete.action'),
      variant: 'destructive',
    });
    if (!confirmed) {
      return;
    }
    this._deletingId.set(media.id);
    const deleted = await this._store.deleteMedia(media.id);
    this._deletingId.set(undefined);
    if (deleted) {
      this._toast.success(this._i18n.translate('mediaLibrary.delete.done'));
      // The deleted tile took the focus with it.
      this._libraryHeading().nativeElement.focus();
    }
  }
}
