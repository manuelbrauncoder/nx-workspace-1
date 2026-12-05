# State management

State lives in plain signals. There is no state library and no store base class. Each feature has one store that reads through `rxResource`, writes through `mutation()` and exposes every asynchronous operation in the same shape, `AsyncState`.

The building blocks are in [packages/shared/core/src/state/](../../packages/shared/core/src/state). The reference store is [notes.store.ts](../../apps/angular-base/src/app/features/notes/state/notes.store.ts).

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

readonly notes = valueOr(this._notes, []);
readonly isEmpty = computed(() => this.notes().length === 0);
readonly notesState = asyncState(this._notes);

readonly note = valueOr(this._note, undefined);
readonly noteState = asyncState(this._note);
```

Points to note:

- Resources stay private. The store hands out readonly signals and `computed` values, so components cannot write to the state
- `value()` of a resource in the error state throws. Read it through `valueOr(resource, fallback)` ([resource-value.ts](../../packages/shared/core/src/state/resource-value.ts)), which gives the fallback while the resource has no value
- A resource with `params` loads when the params change and stays `idle` while they are `undefined`. `select(id)` only sets a signal, the resource does the rest
- `asyncState()` maps `reloading` to `loading`

### Writing

Writes are methods that send their operation through a `Mutation` and return its promise:

[packages/shared/core/src/state/mutation.ts](../../packages/shared/core/src/state/mutation.ts)

```ts
export interface Mutation {
  readonly state: Signal<AsyncState>;
  /** Resolves with the result, or with `undefined` when the write failed. */
  run<T>(operation: Observable<T>, onSuccess?: (result: T) => void): Promise<T | undefined>;
  /** Resolves with whether the write worked, for writes without a result worth returning. */
  succeeded<T>(operation: Observable<T>, onSuccess?: (result: T) => void): Promise<boolean>;
  /** Back to `idle`, e.g. to drop the failure of an earlier write. */
  reset(): void;
}
```

`run()` sets the state to `loading`, awaits the observable, and ends in `success` or `failure`. It does not throw. A failed write resolves with `undefined` and the failure is in `state`. That is why a store contains no `try/catch`.

What the store does after a successful write, usually patching the loaded list, goes into `onSuccess`. It runs only on success and gets the result:

```ts
private readonly _mutation = mutation();

/** State of the most recent create, update or delete. */
readonly mutationState = this._mutation.state;

create(draft: NoteDraft): Promise<Note | undefined> {
  return this._mutation.run(this._notesRepository.create(draft), (note) =>
    patchResource(this._notes, prepend(note)),
  );
}
```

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

A write without a result, like a delete, cannot tell success from failure through `run()`, since both would be `undefined`. `succeeded()` resolves with `true` or `false` instead:

```ts
delete(id: string): Promise<boolean> {
  return this._mutation.succeeded(this._notesRepository.delete(id), () => {
    patchResource(this._notes, withoutId(id));
    if (this._selectedId() === id) this._selectedId.set(undefined);
  });
}
```

`onSuccess` cannot wait for anything. When the caller must only continue after a second request, such as loading the signed-in user after joining an event, the method awaits `run()` and makes that request itself.

### One mutation or several

A store normally has one `mutation()` and exposes its state as `mutationState`. The state then describes the most recent write, which is enough when only one write runs at a time, as with a form that is submitted.

Writes that can run in parallel and must not overwrite each other's state each get their own `mutation()`, for example a background autosave next to an explicit delete. `NotesStore` keeps one for images (`imageMutationState`): they are uploaded after the note itself, and a failed upload must not hide that the note was saved.

Call `reset()` when an old failure should no longer be shown. `NotesStore.select()` does this, so a failed save does not reappear when the user opens another note.

### Updating the list after a write

After a successful write, update the loaded data locally instead of fetching it again:

[packages/shared/core/src/state/patch-resource.ts](../../packages/shared/core/src/state/patch-resource.ts)

```ts
export function patchResource<T>(resource: WritableResource<T>, change: (value: T) => T): void {
  const status = resource.status();
  if (status === 'resolved' || status === 'local') {
    resource.update(change);
  } else {
    resource.reload();
  }
}
```

`patchResource()` applies the change only when the resource holds loaded data. Writing to a resource that is still loading would cancel that load, so in every other state it reloads instead. Use it for every local update of a list.

The common changes to a list of items with an `id` are ready in [list-updaters.ts](../../packages/shared/core/src/state/list-updaters.ts): `prepend(item)`, `append(...items)`, `moveToTop(item)`, `replaceById(item)`, `updateById(id, change)` and `withoutId(id)`:

```ts
patchResource(this._notes, withoutId(id));
patchResource(this._users, replaceById(user));
```

A change that is none of these is an inline function. It must be pure and return a new array. Signals are never mutated in place.

### Why no state library

NgRx SignalStore was compared against these helpers on `NotesStore`. It would not have shortened the writes, since NgRx has no concept of a write and the store would still need `mutation()` and `patchResource()`. Its entity helpers only work when the list is loaded through `rxMethod` instead of a resource, which loses waiting for the data during SSR, cancelling on a param change and `asyncState()`. The helpers here give the same readability without a dependency.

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

`delete` always means a request to the server, `remove` only a change in memory. Reads end in `State` and writes in `MutationState`, so the template shows which one it renders. A private resource carries the name of its data (`_notes`, `_note`), a private mutation the scope of its state (`_imageMutation`).

### Waiting for data before a page opens

Normally a page opens at once and `app-async-content` shows a spinner. When the content must be there the moment the page opens, a route guard can wait for it with `settled(resource, injector)` ([settled.ts](../../packages/shared/core/src/state/settled.ts)), which resolves once the resource is no longer loading, whether it failed or not. In `portfolio-web` `PortfolioStore.loadPortfolio()` uses it, so the router finds the section of a `/#projects` link. Route providers outlive the page, so such a store loads again on every visit and keeps the old data on screen while it does.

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
- Read with `rxResource`, expose `asyncState(resource)` and the data through `valueOr()`
- Write through `mutation().run()` or `succeeded()`, follow-up work in `onSuccess`, no `try/catch` in the store
- After a successful write call `patchResource()` with a list updater instead of reloading
- Create `AsyncState` values only through `idle()`, `loading()`, `success()`, `failed()`
- Use `set` and `update` on signals, never mutate their value
- No store base class. Shared behavior becomes a function in `packages/shared/core/src/state/`
- Names as in [Naming](#naming): the verbs of the repository, `<data>State` for reads, `…MutationState` for writes
