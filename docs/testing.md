# Running tests

Every project with tests has a `test` target that runs Vitest. The Angular projects render components in jsdom, see [Frontend testing](frontend/testing.md). The API projects send real HTTP requests to the Express app and use Postgres, see [Backend testing](backend/testing.md). All commands run from the workspace root.

## Before you start

The API tests need Postgres:

```bash
docker compose up -d
```

They create and migrate their own `*_test` databases and need no `.env`. The frontends and `server-core` need nothing.

## One product

| Command               | Projects                                   |
| --------------------- | ------------------------------------------ |
| `pnpm test`           | All projects with tests                    |
| `pnpm test:portfolio` | `portfolio-api`, `portfolio-web`           |
| `pnpm test:vyte`      | `vyte-api`, `vyte-web`                     |
| `pnpm test:dartomat`  | `dartomat-api`, `dartomat-web`             |
| `pnpm test:base`      | `express-api-base`, `angular-base`         |
| `pnpm test:shared`    | `core`, `ui`, `server-core`, `server-auth` |

The scripts select projects by their scope tag (`nx run-many -t test -p tag:scope:portfolio`), so a new project of a product is part of its script without a change. A product script does not run the shared libs it uses; after a change to a lib, run `pnpm test:shared` too, or `affected` as below. Options after the script go to Nx: `pnpm test:vyte --skip-nx-cache`.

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

The job "Quality checks" in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs `pnpm nx affected -t lint typecheck test build` for every pull request, with a Postgres service for the API tests. Next to it, the images of the affected apps are built and smoke-tested ([`tools/scripts/smoke-test-image.sh`](../tools/scripts/smoke-test-image.sh)). A push to `main` runs nothing, a release tag only builds, smoke-tests and pushes its image. Details in [Deployment](deployment.md#the-pipeline).

## Never run pnpm in an app folder

Every app in `apps/` has a `package.json` of its own (version, and for the APIs the dependencies of the image) and is not part of the pnpm workspace. `pnpm` or `pnpm exec` with the folder of an app as the working directory installs a second `node_modules` and a `pnpm-lock.yaml` there before it runs anything. Two copies of a package then break typecheck and tests, e.g. drizzle types that do not match or a 500 instead of a 413 in upload tests.

Should it happen, delete everything in `node_modules` of the app except `.vite` (the Vitest cache, the only thing there normally) and the app's `pnpm-lock.yaml`.
