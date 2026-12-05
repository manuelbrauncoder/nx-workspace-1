import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NotesRepository } from '@api/notes/notes.repository';
import { asyncState } from '@core/state/async-state';
import { append, moveToTop, prepend, updateById, withoutId } from '@core/state/list-updaters';
import { mutation } from '@core/state/mutation';
import { patchResource } from '@core/state/patch-resource';
import { valueOr } from '@core/state/resource-value';
import { Note, NoteDraft, NoteImage } from '../model/note';

/** Feature state for notes. Provided in the feature routes, so it lives as long as the feature. */
@Service({ autoProvided: false })
export class NotesStore {
  private readonly _notesRepository = inject(NotesRepository);

  private readonly _list = rxResource({
    stream: () => this._notesRepository.getAll(),
    defaultValue: [] as Note[],
  });

  private readonly _selectedId = signal<string | undefined>(undefined);
  private readonly _detail = rxResource({
    params: () => this._selectedId(),
    stream: ({ params: id }) => this._notesRepository.getById(id),
  });

  private readonly _mutation = mutation();
  // Images are written after the note itself. With a state of their own, a failed upload does
  // not hide that the note was saved.
  private readonly _imageMutation = mutation();

  readonly notes = valueOr(this._list, []);
  readonly isEmpty = computed(() => this.notes().length === 0);
  readonly listState = asyncState(this._list);

  readonly selected = valueOr(this._detail, undefined);
  readonly detailState = asyncState(this._detail);

  /** State of the most recent create, update or delete. */
  readonly mutationState = this._mutation.state;
  /** State of the most recent upload or deletion of images. */
  readonly imageMutationState = this._imageMutation.state;

  /** Loads a single note for editing. Pass `undefined` to clear the selection. */
  select(id: string | undefined): void {
    this._selectedId.set(id);
    this._mutation.reset();
    this._imageMutation.reset();
  }

  reload(): void {
    this._list.reload();
  }

  create(draft: NoteDraft): Promise<Note | undefined> {
    return this._mutation.run(this._notesRepository.create(draft), (note) =>
      patchResource(this._list, prepend(note)),
    );
  }

  update(id: string, draft: NoteDraft): Promise<Note | undefined> {
    return this._mutation.run(this._notesRepository.update(id, draft), (note) => {
      patchResource(this._list, moveToTop(note));
      if (this._selectedId() === id) this._detail.set(note);
    });
  }

  remove(id: string): Promise<boolean> {
    return this._mutation.succeeded(this._notesRepository.delete(id), () => {
      patchResource(this._list, withoutId(id));
      if (this._selectedId() === id) this._selectedId.set(undefined);
    });
  }

  /** Adds images to a note. The backend stores all of them or none. */
  uploadImages(id: string, files: File[]): Promise<NoteImage[] | undefined> {
    return this._imageMutation.run(this._notesRepository.uploadImages(id, files), (images) =>
      this._patchImages(id, append(...images)),
    );
  }

  removeImage(id: string, imageId: string): Promise<boolean> {
    return this._imageMutation.succeeded(this._notesRepository.deleteImage(id, imageId), () =>
      this._patchImages(id, withoutId(imageId)),
    );
  }

  private _patchImages(id: string, change: (images: NoteImage[]) => NoteImage[]): void {
    const patchNote = (note: Note): Note => ({ ...note, images: change(note.images) });
    patchResource(this._list, updateById(id, patchNote));
    if (this._selectedId() === id) {
      patchResource(this._detail, (note) => note && patchNote(note));
    }
  }
}
