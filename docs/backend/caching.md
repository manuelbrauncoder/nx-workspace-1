# Caching with Redis

An API app can keep data that is read often and changed rarely in Redis. Today one endpoint uses it: `GET /api/v1/portfolio`, the content of the portfolio start page. Every visit to the site asks for it, and it changes only when the admin saves a section.

The cache is optional. Without `REDIS_URL` the API reads Postgres on every request, as it did before.

## How it works

**Cache-aside with versioned keys.** The service asks Redis first. On a miss it loads the page from Postgres, answers and stores the result. A save of a section increments a version number, which moves every reader to new keys at once. The next request loads the page anew, the old keys run out with their lifetime.

```text
GET /portfolio?lang=de
  admin session?  ── yes ──> Postgres with drafts                     X-Cache: BYPASS
        │ no
  read portfolio:page:version (n; created from the clock if missing)
        │ Redis did not answer ──> Postgres, nothing stored               X-Cache: MISS
  Redis portfolio:page:v<n>:de?  ── hit ──> answer from Redis         X-Cache: HIT
        │ miss
  Postgres without drafts ──> store as v<n> (TTL) ──> answer          X-Cache: MISS

POST / PATCH /portfolio/<section>
  write to Postgres ──> INCR portfolio:page:version
```

| Event                                  | What happens in Redis                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A section is saved (`POST`/`PATCH`)    | After the write to Postgres the version goes up by one. Nothing is overwritten                           |
| The next visitor                       | `MISS`: one read from Postgres, the answer is stored under the new version                               |
| Every visitor after that               | `HIT` until the next save                                                                                |
| The lifetime (`cache.ttlSeconds`) ends | The key is gone, the next visitor stores it again. Old versions disappear this way                       |
| Redis restarts (no persistence)        | Starts empty, the version starts anew at the clock (ms), and the cache fills on the next visits          |
| The seed script                        | Creates sections through `createSection()`, which increments the version                                 |
| A request with an admin session        | Never reads or writes the cache: its page has the drafts                                                 |
| Data changed by SQL or a migration     | Nothing, the service did not write. Run `redis-cli -n 1 INCR portfolio:page:version` on the server after |

**Why versions instead of deleting the keys.** A visitor whose miss reads Postgres just before a save, and stores the page just after it, would put the old page back into a deleted key and hide the save for an hour. With versions the visitor read the version before Postgres, so the old page lands under the old version, which nobody reads any more. The cache only ever holds what a request read from Postgres, never a page that a write built.

**Drafts never reach the cache.** Only the public page is cached. A request with an admin session goes straight to Postgres (`getPage(lang, { includeDrafts: true })`), so a draft project cannot end up in a key visitors read, and the admin always sees the current drafts.

**Keys**: `portfolio:page:version` (a number without lifetime) and per version `portfolio:page:v<n>:de`, `:en` and `:all` (no `lang`, both languages). Each app uses its own Redis database number (portfolio-api `1`), so the keys of two apps never meet.

## Fail-open

A cache must not take the API down with it. [`cache.ts`](../../packages/server/core/src/cache.ts) in `server-core` therefore never throws:

- Without `REDIS_URL` every read is a miss and every write does nothing. The responses carry no `X-Cache` header then
- While Redis is down or connecting, commands are rejected at once instead of waiting in a queue (`disableOfflineQueue`), and a command that takes longer than 250 ms counts as failed. The request answers from Postgres as a `MISS`
- The client reconnects by itself, with a growing pause up to 10 s. At startup `connectCache()` waits at most 2 s, then the API starts without the cache
- Without an answer for the version the request does not touch the cache at all: any version it guessed could be an old one with an old page
- A command queue for a Redis that hangs holds at most 100 commands, then new ones fail at once
- Failures are logged as a warning at most once a minute. The log never contains the URL, it carries the password. A URL that cannot be parsed (an unencoded `/` or `#` in the password) stops the API at startup with a config error that does not print it
- `server-core` closes the connection on shutdown through `onShutdown()`. `server.ts` does not import the cache, so apps without it never load the Redis client

**A save Redis missed.** When a save cannot move the version on (Redis down or refusing), the save still succeeds and the API logs a warning. Until a later request moves the version on, visitors get the page from Postgres, never from the cache, which may still hold the old page, for example a project the admin just unpublished. The API runs as one process, so this flag lives in memory. A restart of the API in that window loses it: then Redis may serve the old page until the lifetime ends (1 hour by default), or run the `INCR` above. A dropped connection alone heals within milliseconds, node-redis reconnects at once.

## Seeing it work

Every answer of `GET /portfolio` says where the page came from, as long as `REDIS_URL` is set:

```bash
curl -s -D - -o /dev/null "http://localhost:3100/api/v1/portfolio?lang=de" | grep -iE "x-cache|server-timing"
# x-cache: MISS
# server-timing: page;dur=14.2;desc="cache miss"

curl -s -D - -o /dev/null "http://localhost:3100/api/v1/portfolio?lang=de" | grep -iE "x-cache|server-timing"
# x-cache: HIT
# server-timing: page;dur=0.6;desc="cache hit"
```

`Server-Timing` is the time the API spent loading the page, without the network. Chrome shows it in the DevTools: Network, the request `portfolio?lang=de`, tab "Timing", section "Server Timing". The SSR server of `portfolio-web` makes this request, so look at it in the API's own answer or with curl.

What is in Redis:

```bash
docker compose exec redis redis-cli -n 1 keys 'portfolio:*'
docker compose exec redis redis-cli -n 1 get portfolio:page:version
docker compose exec redis redis-cli -n 1 ttl portfolio:page:v1:de
```

The browser does not cache the page: it stays `Cache-Control: private, no-cache` with `Vary: Cookie`, because the answer for the admin contains the drafts. Redis sits behind the API, so a saved change is visible on the next request.

## Configuration

| Where                       | Key                | Meaning                                                                                        |
| --------------------------- | ------------------ | ---------------------------------------------------------------------------------------------- |
| Environment variable        | `REDIS_URL`        | `redis://[:password@]host:port/db`, or `rediss://` for TLS. Empty or unset turns the cache off |
| JSON config (`server-core`) | `cache.ttlSeconds` | Lifetime of a cached value, default `3600`                                                     |

Locally `docker compose up -d` starts Redis next to Postgres (port 6379 on `127.0.0.1` only, no password, no persistence), and `.env.example` of portfolio-api points to database `1`. On the server portfolio-api uses the shared Redis of the stack with its password.

## Using it in another app

The functions in `@server/core/cache` know no features:

```ts
import { cacheDelete, cacheGet, cacheSet } from '@server/core/cache';

const cached = await cacheGet<Event>(`vyte:event:${id}`);
if (cached !== undefined) return cached;
const event = await loadEvent(id);
await cacheSet(`vyte:event:${id}`, event); // lifetime from cache.ttlSeconds, or a third argument

// after every write that changes the event
await cacheDelete(`vyte:event:${id}`);
```

`cacheDelete()` returns `false` when Redis was not reachable. Data that many requests read at once and that a save must never lose to a slow reader, like the start page, uses a version instead: `cacheVersion()` before the database read and in the keys, `cacheNextVersion()` after a write (see `portfolio.service.ts`). A version that is missing starts at the clock, so a lost version key never brings back a page stored under an earlier number. A read is two commands: `SET <version key> <now> NX GET` creates a missing version and returns the current one in one step (Redis 7 or newer), then `GET` of the page. A save sends `SET … NX` and `INCR` as one `MULTI` block.

- Call `connectCache()` in `src/index.ts` before `startServer()`, which closes the connection on shutdown. A script that writes calls `connectCache()` first (the client is not ready otherwise and the invalidation fails) and `closeCache()` at the end, otherwise the open connection keeps it running
- Cache only what is the same for everyone who reads the key. Data that depends on the user or the role needs the user in the key or no cache
- Prefix the keys with the app, and give the app its own database number in `REDIS_URL`
- Invalidate in the service function that writes, after the write succeeded, so every way to change the data (routes, seed, scripts) invalidates

## Tests

The tests use a real Redis like they use a real Postgres: `docker compose up -d` locally, a service in the CI job `checks`. The tests of portfolio-api use database `2` (`TEST_REDIS_URL` to change it), never `1` of `nx serve`, which they would empty. The tests of `server-core` use database `15`, so projects running at the same time never share keys. [`testing/cache.ts`](../../packages/server/core/src/testing/cache.ts) clears the database before each test, only with `NODE_ENV=test`, and lets a test look at the stored keys.

- [`cache.test.ts`](../../packages/server/core/src/cache.test.ts): storing and reading, the lifetime, deleting, versions, no URL, an unreachable Redis
- [`portfolio.cache.test.ts`](../../apps/portfolio-api/src/features/portfolio/portfolio.cache.test.ts): `MISS` then `HIT`, one key per language, a save moves to a new version, a slow reader cannot hide a save, an unpublished project disappears, a save Redis refused never brings the old page back (checked to fail without the flag), drafts never reach the cache
- [`portfolio.cache-down.test.ts`](../../apps/portfolio-api/src/features/portfolio/portfolio.cache-down.test.ts): the API with a Redis that does not answer still serves and saves the page, and warns that the cache could not be invalidated
