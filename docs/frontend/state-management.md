# State management

State lives in plain signals. There is no state library and no store base class. Each feature has one store that reads through `rxResource`, writes in plain `async` methods and exposes every asynchronous operation in the same shape, `AsyncState`. Stores are written out on purpose: what a method does can be read in the method, without knowing a helper.

`AsyncState` and `asyncState()` are in [packages/shared/core/src/state/](../../packages/shared/core/src/state). The reference store is [notes.store.ts](../../apps/angular-base/src/app/features/notes/state/notes.store.ts).

## `AsyncState`

Every read and every write is described by the same two fields:

[packages/shared/core/src/state/async-state.ts](../../packages/shared/core/src/state/async-state.ts)

```ts
export type LoadingState = 'idle' | 'loading' | 'success' | 'failure';

export interface AsyncState {
  loadingState: LoadingState;
  /** Set exactly when `loadingState` is `'failure'`. */
  failure: Failure | undefined;
}
```

Create states only through `idle()`, `loading()`, `success()` and `failed(failure)`. These helpers keep the two fields consistent, so there is never a `'success'` that carries a failure.

Because every operation looks the same, the template side is the same everywhere too: one component, `app-async-content`, renders any `AsyncState`. See [Error handling](error-handling.md#showing-failures).

## A store

A store is a service that is not provided in root. It is listed in the `providers` of the feature routes, so it is created with the feature and its state is gone when the user leaves:

```ts
@Service({ autoProvided: false })
export class NotesStore {
  private readonly _notesRepository = inject(NotesRepository);
  // ...
}
```

```ts
// notes.routes.ts
providers: [NotesStore],
```

A store injects the repositories of the API layer directly and uses the `model` of its feature. It never sees HTTP or DTOs: the repository hands out models only. A feature that needs several API resources injects several repositories into its store.

### Reading

Reads are resources. `asyncState(resource)` derives the `AsyncState` from the resource status:

```ts
private readonly _notes = rxResource({
  stream: () => this._notesRepository.getAll(),
  defaultValue: [] as Note[],
});

private readonly _selectedId = signal<string | undefined>(undefined);
private readonly _note = rxResource({
  params: () => this._selectedId(),
  stream: ({ params: id }) => this._notesRepository.getById(id),
});

// `value()` of a failed resource throws, so every read checks `hasValue()` first.
readonly notes = computed(() => (this._notes.hasValue() ? this._notes.value() : []));
readonly isEmpty = computed(() => this.notes().length === 0);
readonly notesState = asyncState(this._notes);

readonly note = computed(() => (this._note.hasValue() ? this._note.value() : undefined));
readonly noteState = asyncState(this._note);
```

Points to note:

- Resources stay private. The store hands out readonly signals and `computed` values, so components cannot write to the state
- `value()` of a resource in the error state throws, hence the `hasValue()` check in every read
- A resource with `params` loads when the params change and stays `idle` while they are `undefined`. `select(id)` only sets a signal, the resource does the rest
- `asyncState()` maps `reloading` to `loading`

### Writing

A write is an `async` method. It sets its state to `loading()`, awaits the request, changes the loaded data and ends in `success()`. A failure ends in `failed(toFailure(error))` and resolves with `undefined` or `false`, so the method never throws and the component needs no `try/catch`:

```ts
private readonly _mutationState = signal<AsyncState>(idle());

/** State of the most recent create, update or delete. */
readonly mutationState = this._mutationState.asReadonly();

async create(draft: NoteDraft): Promise<Note | undefined> {
  this._mutationState.set(loading());
  try {
    const note = await firstValueFrom(this._notesRepository.create(draft));
    this._notes.update((notes) => [note, ...notes]);
    this._mutationState.set(success());
    return note;
  } catch (error) {
    this._mutationState.set(failed(toFailure(error)));
    return undefined;
  }
}
```

A write without a result, like a delete, resolves with `true` or `false`.

The caller gets the result back and decides what happens next:

[apps/angular-base/src/app/features/notes/ui/note-editor/note-editor.ts](../../apps/angular-base/src/app/features/notes/ui/note-editor/note-editor.ts)

```ts
private async _save(): Promise<void> {
  const id = this.id();
  const draft = this._draft();
  const saved = id ? await this._store.update(id, draft) : await this._store.create(draft);
  if (saved) {
    this._toast.success('Notiz gespeichert');
    await this._router.navigate(['/notes']);
  }
}
```

The frame is the same in every write. Several writes with the same follow-up, such as the requests of `EventsStore` that all answer with the whole event, share a private method in the store. Shared behavior does not move into a helper in `core`, so every store can be read on its own.

### One state or several

A store normally has one `_mutationState` and exposes it as `mutationState`. It describes the most recent write, which is enough when only one write runs at a time, as with a form that is submitted.

Writes that can run in parallel and must not overwrite each other's state each get their own signal, for example a background autosave next to an explicit delete. `NotesStore` keeps one for images (`imageMutationState`): they are uploaded after the note itself, and a failed upload must not hide that the note was saved.

Set the state back to `idle()` when an old failure should no longer be shown. `NotesStore.select()` does this, so a failed save does not reappear when the user opens another note.

### Changing the loaded data after a write

After a successful write, change the loaded data with `update()` or `set()` of the resource instead of fetching it again. A `reload()` would make `asyncState()` report `loading`, and `app-async-content` would replace the list with its skeleton for a moment:

```ts
this._notes.update((notes) => notes.filter((existing) => existing.id !== id));
```

The change is a plain, pure function that returns a new array. Signals are never mutated in place. A resource that is only loaded on request (`loadEvents()`, `loadMedia()`) is changed only once it was requested.

### Why no state library and no helpers

NgRx SignalStore was compared on `NotesStore`. It has no concept of a write with a state, so each write would still need the same frame, inside `withMethods`. The store helpers that existed for a while (`mutation()`, `valueOr()`, `patchResource()`, list updaters) made the stores shorter but harder to read: what a write did depended on a callback and on helpers one had to know. Written out, a store is longer, but every method reads from top to bottom.

## Naming

The names follow the repository, so one verb runs from the HTTP call to the template. A store adds names for reading and for its own state:

| Concept                             | Name                                                               | Example                                                                 |
| ----------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Write to the server                 | the verb of the repository                                         | `create(draft)`, `update(id, draft)`, `delete(id)`, `setRole(id, role)` |
| Create or update in one             | `save(…)`                                                          | `LegalEditorStore.save(name, html)`                                     |
| Write to a sub-resource             | verb plus noun                                                     | `deleteImage(noteId, imageId)`, `createInvite()`                        |
| Change only local state             | `add…`, `remove…`, `move…`                                         | `SetupStore.removePlayer(index)`                                        |
| Choose what a detail resource loads | `select(key)`                                                      | `select(id)`, `LegalStore.select(name)`                                 |
| Start a lazy resource               | `load<Thing>()`                                                    | `loadEvents()`, `loadMedia()`                                           |
| Load again                          | `reload()`, `reload<Thing>()` when the store has several resources | `reloadInvites()`                                                       |
| Drop old failures                   | `resetMutations()`                                                 | resets every mutation of the store                                      |
| Loaded data                         | the noun                                                           | `notes`, `note`                                                         |
| State of a read                     | `<data>State`                                                      | `notesState`, `noteState`                                               |
| State of a write                    | `mutationState`, `<scope>MutationState` with several mutations     | `imageMutationState`, `signOutMutationState`                            |
| Boolean                             | `is…`, `has…`, `can…`                                              | `isEmpty`, `isBusy`, `canStart`                                         |
| Count                               | `<thing>Count`                                                     | `unreadCount`, `freeCount`                                              |

`delete` always means a request to the server, `remove` only a change in memory. Reads end in `State` and writes in `MutationState`, so the template shows which one it renders. A private resource carries the name of its data (`_notes`, `_note`), a private state signal the name of what it exposes (`_imageMutationState`).

### Waiting for data before a page opens

Normally a page opens at once and `app-async-content` shows a spinner. When the content must be there the moment the page opens, a route guard can wait for it. In `portfolio-web` `PortfolioStore.loadPortfolio()` does this, so the router finds the section of a `/#projects` link: it turns `isLoading` of the resource into an observable and waits until it is `false`. Route providers outlive the page, so such a store loads again on every visit and keeps the old data on screen while it does.

## In the component

Components inject the store, read its signals and call its methods. They hold no copy of the store's state.

[apps/angular-base/src/app/features/notes/ui/notes-list/notes-list.html](../../apps/angular-base/src/app/features/notes/ui/notes-list/notes-list.html)

<!-- prettier-ignore -->
```html
@if (_store.mutationState().failure; as failure) {
  <app-failure-alert class="mt-6" [failure]="failure" heading="Die Aktion ist fehlgeschlagen" />
}

<app-async-content
  [state]="_store.notesState()"
  (retry)="_store.reload()"
  failureHeading="Die Notizen konnten nicht geladen werden"
  loadingIndicator="skeleton"
  retryable
>
  <ng-template>
    @for (note of _store.notes(); track note.id) {
      <li><app-note-card [note]="note" (remove)="_remove(note.id)" /></li>
    }
  </ng-template>
</app-async-content>
```

Derived values for a single component, such as "is the save button busy", are a `computed` in that component:

```ts
private readonly _saving = computed(() => this._store.mutationState().loadingState === 'loading');
```

## Rules in short

- One store per feature, `@Service({ autoProvided: false })`, provided in the feature routes
- Read with `rxResource`, expose `asyncState(resource)` and the data through a `computed` that checks `hasValue()`
- Write in `async` methods: `loading()`, request, change the data, `success()`, and `failed(toFailure(error))` in the `catch`. Resolve with `undefined` or `false` on failure, never throw
- After a successful write change the resource with `update()` or `set()` instead of reloading
- Create `AsyncState` values only through `idle()`, `loading()`, `success()`, `failed()`
- Use `set` and `update` on signals, never mutate their value
- No store base class and no store helpers. A frame shared by several writes is a private method of the store
- Names as in [Naming](#naming): the verbs of the repository, `<data>State` for reads, `…MutationState` for writes
