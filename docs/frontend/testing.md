# Testing

The specs of the Angular projects run with Vitest and Analog in jsdom: a DOM built in JavaScript that runs in Node, without a browser. They render components with `TestBed`, click and type, and check what the page shows. HTTP never leaves the test: API classes are tested against `HttpTestingController`, everything above them gets a fake of the API class. How to run them is in [Running tests](../testing.md).

## Setup

Each project's `vite.config.mts` sets `environment: 'jsdom'` and loads `src/test-setup.ts` before every spec file. It calls `setupTestEnvironment()` from `@core/testing/setup-test-environment`:

```ts
setupTestEnvironment([
  { provide: APP_NAME, useValue: 'Vyte' },
  provideI18nTesting({ shared: [uiI18n, appI18n], sharedDe: [uiDe, appDe] }),
]);

registerAccessibilityMatcher();
```

- **Zoneless test bed**: as in the app. Wait for rendering with `await fixture.whenStable()`, for a store with `TestBed.inject(ApplicationRef).whenStable()`
- **`matchMedia`**: jsdom has none, the setup adds one that never matches. Tests see the light theme and no reduced motion
- **German texts**: `provideI18nTesting()` makes the shared texts of `ui` and the app available synchronously and resets the language cookie and `<html lang>` before every test. Expectations use the German texts
- **`toBeAccessible()`**: `registerAccessibilityMatcher()` from `@shared/testing/accessibility` registers it. `vyte-web`, `portfolio-web` and `ui` call it; `angular-base` and `dartomat-web` do not yet and have no accessibility tests

Specs sit next to the code they test and end in `.spec.ts`. Vitest does not check types, `pnpm nx typecheck <project>` does, specs included.

## By layer

| Layer     | Reference                                                                   | How                                                                |
| --------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| API class | `apps/angular-base/src/api/notes/notes.api.spec.ts`                         | `provideHttpClientTesting()`, a fake `AppConfigService`            |
| Mapper    | `apps/angular-base/src/api/notes/note-dto.mapper.spec.ts`                   | `TestBed.inject()` the mapper, both directions                     |
| Model     | `apps/vyte-web/src/app/features/guests/model/guest-list.spec.ts`            | Plain functions, no `TestBed`                                      |
| Store     | `apps/angular-base/src/app/features/notes/state/notes.store.spec.ts`        | The real store with a fake API class                               |
| Page      | `apps/angular-base/src/app/features/notes/ui/notes-list/notes-list.spec.ts` | A fake store with signals, or the real store with a fake API class |
| Layout    | `apps/vyte-web/src/app/layout/app-shell/app-shell.spec.ts`                  | `RouterTestingHarness`, a fake `AuthStore`                         |

### API classes

The API class is tested with the real `HttpClient` and `HttpTestingController`. A spec checks the URL from `apiBaseUrl`, the method, the body, encoded ids, that the wrapper object is unpacked and that the result is a model:

```ts
TestBed.configureTestingModule({
  providers: [
    provideHttpClient(),
    provideHttpClientTesting(),
    { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.com' } },
  ],
});

const notes = firstValueFrom(api.getAll());
backend.expectOne('https://api.example.com/notes').flush({ notes: [DTO] });
expect((await notes)[0].updatedAt).toEqual(new Date(DTO.updatedAt));
```

`afterEach(() => backend.verify())` makes sure no request was left open.

### Stores

A store is tested for real, with a fake of its API class in place of the real one: a small class in the spec that returns `of(...)` or `throwError(...)`. A spec checks what the signals hold after loading, after a write and after a failure, and that a failed write returns `undefined` or `false` with a `Failure` in the state instead of throwing.

### Pages and components

Two ways, depending on what the page does:

- **A fake store** with signals (`notes-list.spec.ts`), when the page only shows the state. `set()` the signals to `loading()`, `failed(...)` or `success()` and check what is rendered
- **The real store with a fake API class** (`seo-editor.spec.ts` in portfolio-web), when the page and the store work together, e.g. a form that saves. This is the only place where `ui/` may import from `@api/*`

A page loads its i18n scope before it is created, as the route guard does in the app:

```ts
TestBed.configureTestingModule({
  providers: [provideRouter([]), { provide: NotesStore, useValue: store }],
});
await loadI18nScopes(notesListI18n);
const fixture = TestBed.createComponent(NotesList);
await fixture.whenStable();
```

Query the DOM by what a user sees: roles, labels, texts (`[role="alert"]`, the `<label>` of a field). Type into a field by setting `value` and dispatching an `input` event. A navigation is checked with a spy on `Router.navigateByUrl`, a toast with a fake `UiToastService`.

### Accessibility

Every component that renders a page or a form gets a test with axe:

```ts
await expect(element).toBeAccessible();
```

Check the states that change the markup too: errors shown, a dialog open, a disabled button. jsdom computes no layout, so axe checks names, roles, ARIA and structure here, but not color contrast, focus order or touch target sizes. Those need a real browser; until there are browser tests, the agent `a11y-reviewer` and the skill `a11y` cover them.

## What to cover

- **Success**: the rendered content or the mapped result for valid input
- **Failure**: an error state shows `app-failure-alert`, retry calls the store again
- **Empty**: an empty list, a missing optional field, `null` where the wire sends `null`
- **Loading**: the spinner or skeleton, a button with `[loading]`, submit disabled while sending
- **Forms**: required fields, validation messages in German, the request the form sends
- **Mapping**: dates arrive as `Date`, `toDto(toModel(dto))` returns the DTO

Do not test Angular, Spartan or the wrappers of `ui` from an app; test what the app does with them. The wrappers have their own specs in `packages/shared/ui`.

The agent `frontend-test-writer` writes specs in this style.
