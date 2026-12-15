import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NotesApi } from '@api/notes/notes.api';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { AuthStore } from '@features/auth/public-api';
import { firstValueFrom } from 'rxjs';
import { Note, NoteDraft, NoteImage } from '../model/note';

/** Feature state for notes. Provided in the feature routes, so it lives as long as the feature. */
@Service({ autoProvided: false })
export class NotesStore {
  private readonly _notesApi = inject(NotesApi);
  private readonly _auth = inject(AuthStore);

  // The store outlives a sign-out, so the resources are keyed by the signed-in user. Another
  // account must never see the notes of the one before.
  private readonly _notes = rxResource({
    params: () => this._auth.me()?.id,
    stream: () => this._notesApi.getAll(),
    defaultValue: [] as Note[],
  });

  private readonly _selectedId = signal<string | undefined>(undefined);
  private readonly _note = rxResource({
    params: () => {
      const id = this._selectedId();
      return id && this._auth.me() ? { id } : undefined;
    },
    stream: ({ params }) => this._notesApi.getById(params.id),
  });

  private readonly _mutationState = signal<AsyncState>(idle());
  // Images are written after the note itself. With a state of their own, a failed upload does
  // not hide that the note was saved.
  private readonly _imageMutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly notes = computed(() => (this._notes.hasValue() ? this._notes.value() : []));
  readonly isEmpty = computed(() => this.notes().length === 0);
  readonly notesState = asyncState(this._notes);

  readonly note = computed(() => (this._note.hasValue() ? this._note.value() : undefined));
  readonly noteState = asyncState(this._note);

  /** State of the most recent create, update or delete. */
  readonly mutationState = this._mutationState.asReadonly();
  /** State of the most recent upload or deletion of images. */
  readonly imageMutationState = this._imageMutationState.asReadonly();

  /** Loads a single note for editing. Pass `undefined` to clear the selection. */
  select(id: string | undefined): void {
    this._selectedId.set(id);
    this._mutationState.set(idle());
    this._imageMutationState.set(idle());
  }

  reload(): void {
    this._notes.reload();
  }

  async create(draft: NoteDraft): Promise<Note | undefined> {
    this._mutationState.set(loading());
    try {
      const note = await firstValueFrom(this._notesApi.create(draft));
      this._notes.update((notes) => [note, ...notes]);
      this._mutationState.set(success());
      return note;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  /** The updated note moves to the top of the list, as the API sorts by last change. */
  async update(id: string, draft: NoteDraft): Promise<Note | undefined> {
    this._mutationState.set(loading());
    try {
      const note = await firstValueFrom(this._notesApi.update(id, draft));
      this._notes.update((notes) => [note, ...notes.filter((existing) => existing.id !== id)]);
      if (this._selectedId() === id) {
        this._note.set(note);
      }
      this._mutationState.set(success());
      return note;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async delete(id: string): Promise<boolean> {
    this._mutationState.set(loading());
    try {
      await firstValueFrom(this._notesApi.delete(id));
      this._notes.update((notes) => notes.filter((existing) => existing.id !== id));
      if (this._selectedId() === id) {
        this._selectedId.set(undefined);
      }
      this._mutationState.set(success());
      return true;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Adds images to a note. The backend stores all of them or none. */
  async uploadImages(id: string, files: File[]): Promise<NoteImage[] | undefined> {
    this._imageMutationState.set(loading());
    try {
      const images = await firstValueFrom(this._notesApi.uploadImages(id, files));
      this._changeImages(id, (existing) => [...existing, ...images]);
      this._imageMutationState.set(success());
      return images;
    } catch (error) {
      this._imageMutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }

  async deleteImage(id: string, imageId: string): Promise<boolean> {
    this._imageMutationState.set(loading());
    try {
      await firstValueFrom(this._notesApi.deleteImage(id, imageId));
      this._changeImages(id, (existing) => existing.filter((image) => image.id !== imageId));
      this._imageMutationState.set(success());
      return true;
    } catch (error) {
      this._imageMutationState.set(failed(toFailure(error)));
      return false;
    }
  }

  /** Changes the images of a note in the list and, if it is selected, in the detail. */
  private _changeImages(id: string, change: (images: NoteImage[]) => NoteImage[]): void {
    const withNewImages = (note: Note): Note =>
      note.id === id ? { ...note, images: change(note.images) } : note;

    this._notes.update((notes) => notes.map(withNewImages));
    if (this._selectedId() === id) {
      this._note.update((note) => note && withNewImages(note));
    }
  }
}
