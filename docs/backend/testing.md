# Testing

Tests are written with vitest and supertest. They send real HTTP requests to the Express app and use a real Postgres database, so they cover routing, validation, sessions, queries and file handling together.

## Running

Postgres and Redis must be running (`docker compose up -d`). Then `pnpm test:unit:shared` for `server-core` and `server-auth`, and `pnpm test:unit:<product>` for an API with its web app (`pnpm test:unit:vyte`). One file, a test name, watch mode, coverage and why `pnpm` must never run in an app folder: [Running tests](../testing.md).

The tests of auth, admin and account links live in `server-auth`, those of the features and the docs in each app. The unit tests of `server-core` (rich text, config, logger, error handler, rate limit) need no database. Its `vitest.config.ts` sets the environment variables and points `CONFIG_PATH` at `src/testing/test-config.json`, because `config.ts` reads both on import.

## How the test environment is set up

- **Separate database:** tests use `express_api_base_test` (`server-auth` uses `server_auth_test`) in the same Postgres container, never your development data. Each project has its own, because Nx runs the tests of several projects at the same time. It is created automatically on the first run and migrated before every run ([`packages/server/core/src/testing/global-setup.ts`](../../packages/server/core/src/testing/global-setup.ts)). To use another database, set `TEST_DATABASE_URL` (`TEST_DATABASE_URL_SERVER_AUTH` for the lib). `server-auth` migrates with its own migrations in `packages/server/auth/drizzle/`, which contain only the auth tables.
- **Separate cache:** tests that use the Redis cache get their own database number (`server-core` 15, portfolio-api 2, `TEST_REDIS_URL` to change it), which `src/test/setup.ts` empties before each test. See [Caching](caching.md#tests)
- **Separate config:** [`apps/express-api-base/config/test.json`](../../apps/express-api-base/config/test.json) uses small limits (1 MB per file, 3 images per note, 200 px width) so limits can be tested with tiny files, and stores uploads in `uploads/test`.
- **Clean state per test:** before each test all users, notes, images, sessions and account links are deleted and the test uploads folder is emptied ([`apps/express-api-base/src/test/setup.ts`](../../apps/express-api-base/src/test/setup.ts)). Tests therefore do not depend on each other.
- **No parallel files:** test files run one after another because they share the database.

The environment variables for tests are set in [`apps/express-api-base/vitest.config.ts`](../../apps/express-api-base/vitest.config.ts); your `.env` is not used.

## Writing a test

[`apps/express-api-base/src/test/helpers.ts`](../../apps/express-api-base/src/test/helpers.ts) provides the app and signed-in clients. They wrap the helpers from [`packages/server/auth/src/testing/helpers.ts`](../../packages/server/auth/src/testing/helpers.ts), which take the app as their first argument:

```ts
import { describe, expect, it } from 'vitest';
import { signedUpAgent } from '../../test/helpers.js';

describe('notes', () => {
  it('creates a note', async () => {
    const agent = await signedUpAgent('ada@example.com');

    const res = await agent.post('/notes').send({ title: 'First' }).expect(201);

    expect(res.body.note.title).toBe('First');
  });
});
```

`signedUpAgent()` signs up a new user and returns a supertest agent that keeps the session cookie. Create two agents to test that one user cannot reach another user's data.

`adminAgent()` creates the admin from `apps/express-api-base/config/test.json`, as the server does at startup, and returns an agent signed in as that admin.

A limiter reads its limit when its router loads, and `config/test.json` sets every limit so high (1000 or more) that the other tests never reach it. To test a limit, `src/rate-limits.test.ts` lowers it in `config` (frozen only one level deep) before it imports the app with `await import('./test/helpers.js')`. Vitest gives every test file modules of its own, so the other files keep the high limits. A new limiter gets a test there.

Test files live next to the code they test and end in `.test.ts`.

## What is covered

- **Auth** (`server-auth`): sign-up, optional name, duplicate email, invalid input, sign-in with right and wrong credentials, sign-out, missing session, foreign origin.
- **Account links** (`server-auth`): creating, listing and revoking as admin, admin-only access, the public read with one 404 for every bad token, accepting with and without a name, sign-up closed, the 409 for a taken email that leaves the link open, one account for two parallel requests, the token masking of the request log.
- **Admin** (`server-auth`): creating the first admin, access for admins only, listing users, granting and removing admin rights, the block on changing the own account, deleting a user with sessions, the cleanup hooks of features, revoking sessions.
- **Notes** (app): CRUD, sanitizing, validation, missing session, isolation between two users (notes and images), image processing and file cleanup, the all-or-nothing upload, upload limits, removing notes and files when an admin deletes the user.
- **Docs:** the API reference is served, every existing route is documented and every documented route exists, and real responses match the documented shapes.
- **Rate limits:** every limiter answers 429 after its limit, limiters that share a counter share it (sign-up, sign-in and account links; uploads and deletions over the photo link and the stand in vyte), a closed vyte demo does not count, reading routes stay open. One file per project: `rate-limit.test.ts` in `server-auth`, `src/rate-limits.test.ts` in each app with limits of its own.
- **`server-core`:** `config` (reading, defaults of later keys, normalized origins, exit on an invalid file or environment) and `extendConfig()` (own keys, `env`, the merge one level deep), the logger (hidden cookie, referer, set-cookie, location and `err.detail`, masked token segments), the error handler (status and details of an `HttpError`, upload and body errors, a 500 without details, a failed query logged without its parameters), `createRateLimit()` (shape of the 429, failed requests count, per IP, standard headers).

The docs tests mean that adding an endpoint without documenting it fails the suite. When you add a feature, add its router to the list in [`apps/express-api-base/src/features/docs/docs.test.ts`](../../apps/express-api-base/src/features/docs/docs.test.ts).
