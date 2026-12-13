# Running tests

Every project with tests has a `test` target that runs Vitest. The important user flows of vyte and portfolio are also tested end to end in a browser, see [End-to-end tests](#end-to-end-tests). The Angular projects render components in jsdom, see [Frontend testing](frontend/testing.md). The API projects send real HTTP requests to the Express app and use Postgres, see [Backend testing](backend/testing.md). All commands run from the workspace root.

## Before you start

The API tests need Postgres:

```bash
docker compose up -d
```

They create and migrate their own `*_test` databases and need no `.env`. The frontends and `server-core` need nothing.

## One product

The scripts follow `test:<kind>:<product>`. `unit` means everything the Nx target `test` runs, without a browser: the Vitest specs of the frontends and libs, and the API tests, which send real HTTP requests and need Postgres (strictly speaking integration tests). `e2e` means the browser tests against the built apps, see [End-to-end tests](#end-to-end-tests).

| Command                    | Projects                                   |
| -------------------------- | ------------------------------------------ |
| `pnpm test:unit`           | All projects with tests (`pnpm test` too)  |
| `pnpm test:unit:portfolio` | `portfolio-api`, `portfolio-web`           |
| `pnpm test:unit:vyte`      | `vyte-api`, `vyte-web`                     |
| `pnpm test:unit:dartomat`  | `dartomat-api`, `dartomat-web`             |
| `pnpm test:unit:base`      | `express-api-base`, `angular-base`         |
| `pnpm test:unit:shared`    | `core`, `ui`, `server-core`, `server-auth` |

The scripts select projects by their scope tag (`nx run-many -t test -p tag:scope:portfolio`), so a new project of a product is part of its script without a change. A product script does not run the shared libs it uses; after a change to a lib, run `pnpm test:unit:shared` too, or `affected` as below. Options after the script go to Nx: `pnpm test:unit:vyte --skip-nx-cache`.

## More commands

| Command                                            | What it does                                                  |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm nx test vyte-api`                            | One project                                                   |
| `pnpm nx test vyte-api -- src/rate-limits.test.ts` | One file, the path starts in the folder of the project        |
| `pnpm nx test vyte-web -- src/app/features/guests` | All files below a folder                                      |
| `pnpm nx test server-core -- -t "redactTokens"`    | Only tests whose name matches                                 |
| `pnpm nx test vyte-web -- --coverage`              | With a coverage report, see below                             |
| `pnpm nx affected -t test`                         | The projects the current change affects, libs included        |
| `pnpm nx affected -t lint typecheck test build`    | What CI checks, run it before a push with `pnpm format:check` |

Everything after `--` goes to Vitest.

### Watch mode

The `test` target always passes `--run`, so `-- --watch` runs once and stops. To watch, start the Vitest of the workspace root from the folder of the project; its config and, for the APIs, the migrations are found relative to that folder:

```bash
cd apps/vyte-web
../../node_modules/.bin/vitest
```

### Coverage

The Angular projects (the web apps, `core` and `ui`) write the report to `coverage/` in the root, which git ignores. The API apps, `server-core` and `server-auth` have no report directory configured and write it to `coverage/` in their own folder, which git does not ignore; delete it afterwards.

## Cache

Nx keeps the result of a test run. If neither the project nor anything it depends on changed, it prints the stored result instead of running the tests again (`[existing outputs match the cache]`). `--skip-nx-cache` runs them in any case.

## In CI

The job "Quality checks" in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs `pnpm nx affected -t lint typecheck test build` for every pull request, with a Postgres service for the API tests. Next to it, the images of the affected apps are built and smoke-tested ([`tools/scripts/smoke-test-image.sh`](../tools/scripts/smoke-test-image.sh)), and the e2e tests tagged `@critical` of the affected products run. A push to `main` runs nothing, a release tag only builds, smoke-tests and pushes its image. Details in [Deployment](deployment.md#the-pipeline).

## Changing a test

A failing test is a finding, not an obstacle. Adjusting it until it passes removes exactly the bug it was written to catch. This holds for unit, API and e2e tests alike.

- **Expected:** the change alters behaviour on purpose: a model, an endpoint, a text, a rule in [`docs/vyte/spec.md`](vyte/spec.md). Update the tests of that behaviour in the same commit and say why in the commit message. Example: a field of a model is renamed, so the spec of its mapper changes with it.
- **Unexpected:** a test fails that the change was not meant to touch. Leave the test alone until two questions are answered: what does it check, and is the new behaviour intended (a requirement, the spec, an agreement)? If not, fix the code. Example: after a refactoring of the RSVP store, the e2e test no longer sees "Danke, Max Gast!". Look at the store first, not at the test.
- **Unclear:** if it cannot be decided whether the code or the test is wrong, ask instead of making either fit the other.
- **Never just to get green:** loosening an assertion, deleting a case, `skip` or `only`, a longer timeout or an extra retry without knowing the cause. A flaky e2e test has a cause (hydration, shared data, timing); find it instead of softening the test.
- **Say so:** every change to an existing test is named in the pull request or the report of the change, with its reason. New tests need no reason.

## End-to-end tests

Playwright drives the real apps in Chromium: the built web app (server-side rendering included) and the built API, against a database of their own. One project per product, `apps/vyte-e2e` and `apps/portfolio-e2e`, tagged `type:e2e`.

### Running them

Postgres has to run (`docker compose up -d`), and Playwright needs its browser once:

```bash
pnpm exec playwright install chromium
```

| Command                                         | What it runs                                   |
| ----------------------------------------------- | ---------------------------------------------- |
| `pnpm test:e2e`                                 | Every test of every product                    |
| `pnpm test:e2e:critical`                        | Only the tests tagged `@critical`, as in CI    |
| `pnpm test:e2e:vyte`, `pnpm test:e2e:portfolio` | Every test of one product                      |
| `pnpm nx e2e vyte-e2e --grep @critical`         | Playwright options after the project           |
| `pnpm nx e2e vyte-e2e --ui`                     | Playwright UI: pick tests, watch, step through |
| `pnpm nx e2e vyte-e2e --project=mobile`         | Only one browser project (`desktop`, `mobile`) |

`nx e2e` builds web app and API first (`dependsOn` in `project.json`), the result is never cached. Playwright then starts the API from `apps/<api>` (it creates the database `<api>_e2e` with [`tools/scripts/create-database.mjs`](../tools/scripts/create-database.mjs), migrates it, portfolio also seeds it) and the server of the web app. Both use the ports of the dev servers, because the build puts the API address of `apps/<web>/config/app-config.json` into the web app: **stop the dev servers of the product first**, otherwise Playwright stops with "port already used". The API runs with `config/e2e.json`: high rate limits, open sign-up (vyte), no mail (portfolio), uploads in `uploads/e2e`.

A failed run opens the HTML report with a trace per failed test. The report and test output are in `dist/.playwright/apps/<project>/`.

### Writing tests

- **One test, its own data.** Tests create what they need through the API before they open a page: vyte's fixture `host` signs up a new host per test (`src/support/vyte-api.ts`), portfolio reads the admin inbox with the admin of `config/e2e.json`. Nothing is shared and nothing is cleaned up, so tests run in parallel and in any order, and the database keeps growing (drop it with `docker compose exec postgres dropdb -U app vyte_api_e2e` if it bothers you)
- **Find elements like a user**: `getByRole` with the visible German text (`getByRole('button', { name: 'Antwort senden' })`), no test ids. The browser runs with `locale: 'de-DE'`. A failing selector after a text change is intended: the test reads the page like a person
- **Wait for hydration before input.** A server-rendered page looks finished before Angular takes it over, and clicks or input before that get lost. `gotoHydrated(page, url)` (`src/support/hydration.ts`) waits until Angular removed its `ngh` markers. Plain `page.goto()` is enough for a page that is only read
- **Spartan controls**: a radio card or checkbox is clicked by its visible text or role, then checked with `toBeChecked()`. `check()` fails on them, the input sits hidden below the card or the checkbox updates after the click
- **Tag what must never break** with `{ tag: '@critical' }`: those run in every pull request that affects the product. Keep it to the few flows that decide whether the product works (vyte: answering through the guest link, save the date; portfolio: start page, contact form). Everything else runs locally and through the manual workflow
- **Two browser projects**: `desktop` and `mobile` (Pixel 7). A test that needs another path on the phone branches on `isMobile`, as the language test of portfolio does

### In GitHub

- **Pull request**: the job "Affected apps" lists the affected e2e projects (an e2e project depends on its web app and API through `implicitDependencies`). Each runs its `@critical` tests in [`.github/workflows/e2e.yml`](../.github/workflows/e2e.yml) as "E2E critical (<project>)", the job "E2E critical" sums them up and is a required check
- **By hand, any branch**: in the Actions tab pick "E2E", then "Run workflow", choose branch, product (`all`, `vyte-e2e`, `portfolio-e2e`) and suite (`all`, `critical`). From the terminal:

  ```bash
  gh workflow run e2e.yml --ref <branch> -f project=all -f suite=all
  gh run watch
  ```

- A failed run uploads the HTML report with traces as the artifact `playwright-report-…`. Open `index.html` from it, or a single trace with `pnpm exec playwright show-trace <trace.zip>`
- CI retries a failed test once. A test that only passes on the retry shows up as "flaky" in the report: fix it, do not raise the retries

### A new product

Copy `apps/vyte-e2e` (project with tags `type:e2e`, `scope:<product>` and `implicitDependencies`, `playwright.config.mts` with the ports and the database of the product), add `config/e2e.json` to its API, add the project to the dropdown in `e2e.yml` and the scopes in `commitlint.config.mjs`.

## Never run pnpm in an app folder

Every app in `apps/` has a `package.json` of its own (version, and for the APIs the dependencies of the image) and is not part of the pnpm workspace. `pnpm` or `pnpm exec` with the folder of an app as the working directory installs a second `node_modules` and a `pnpm-lock.yaml` there before it runs anything. Two copies of a package then break typecheck and tests, e.g. drizzle types that do not match or a 500 instead of a 413 in upload tests.

Should it happen, delete everything in `node_modules` of the app except `.vite` (the Vitest cache, the only thing there normally) and the app's `pnpm-lock.yaml`.
