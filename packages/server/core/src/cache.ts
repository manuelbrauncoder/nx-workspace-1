// A cache in Redis for data that is read often and changed rarely, e.g. the content of a start
// page. Cache-aside: the caller reads the cache, loads from the database on a miss and writes the
// result back; a write to the data deletes the keys it changes, or moves to a new version of
// them (`cacheVersion()`, `cacheNextVersion()`), see docs/backend/caching.md.
//
// Fail-open: without `REDIS_URL`, while Redis connects or when it is down, every read is a miss
// and every write does nothing, so the app answers from the database as without a cache. A
// failure is logged, never thrown.
//
// @example
// const cached = await cacheGet<Page>('page:de');
// if (cached !== undefined) return cached;
// const page = await loadPage('de');
// await cacheSet('page:de', page);

import { createClient } from 'redis';
import { config } from './config';
import { logger } from './logger';
import { onShutdown } from './shutdown';

type CacheClient = ReturnType<typeof createClient>;

/** A slow Redis must not slow the request down more than the database it replaces. */
const COMMAND_TIMEOUT_MS = 250;
/** How long `connectCache()` waits at startup before the app starts without a cache. */
const CONNECT_TIMEOUT_MS = 2000;
/** At most one warning per minute while Redis is down, it reconnects every few seconds. */
const WARNING_INTERVAL_MS = 60_000;
/** Commands waiting for a Redis that hangs, beyond that new ones fail at once. */
const MAX_QUEUED_COMMANDS = 100;

let client: CacheClient | undefined;
let lastWarning = 0;

// Only an app that imports the cache closes it, the others never load the Redis client.
onShutdown(closeCache);

function warn(message: string, error: unknown): void {
  const now = Date.now();
  if (now - lastWarning < WARNING_INTERVAL_MS) return;
  lastWarning = now;
  // the error names host and port at most, never the URL with its password
  logger.warn({ err: error }, message);
}

/** The client, created on first use. Undefined without `REDIS_URL`. */
function cacheClient(): CacheClient | undefined {
  if (!config.redisUrl) return undefined;
  if (!client) {
    try {
      client = createClient({
        url: config.redisUrl,
        // reject commands while reconnecting instead of queueing them: a miss is cheaper than a wait
        disableOfflineQueue: true,
        commandsQueueMaxLength: MAX_QUEUED_COMMANDS,
        socket: {
          connectTimeout: CONNECT_TIMEOUT_MS,
          // 0.5 s, 1 s, 1.5 s … up to 10 s between attempts, forever
          reconnectStrategy: (retries) => Math.min((retries + 1) * 500, 10_000),
        },
      });
    } catch {
      // The error of an unparsable URL contains the URL with the password: never log it. The
      // config check rejects such a URL at startup already.
      logger.warn('Redis cache disabled, REDIS_URL cannot be parsed');
      return undefined;
    }
    // without a listener an error event would end the process
    client.on('error', (error: unknown) =>
      warn('Redis cache unavailable, using the database', error),
    );
    client.on('ready', () => logger.info('Redis cache connected'));
    client.connect().catch((error: unknown) => warn('Redis cache could not connect', error));
  }
  return client;
}

/** Whether a Redis URL is configured, not whether Redis is reachable right now. */
export function cacheEnabled(): boolean {
  return config.redisUrl !== undefined;
}

/**
 * Connects at startup, so the first requests can already use the cache. Resolves once connected
 * or after a short wait, never rejects: the app starts without Redis too.
 */
export async function connectCache(): Promise<void> {
  const redis = cacheClient();
  if (!redis) {
    logger.info('Redis cache disabled, REDIS_URL is not set');
    return;
  }
  if (redis.isReady) return;
  const connected = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), CONNECT_TIMEOUT_MS);
    redis.once('ready', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
  if (!connected) logger.warn('Redis cache not reachable at startup, starting without it');
}

/** Runs a command on a ready client within the timeout. Undefined when that is not possible. */
async function run<T>(command: (redis: CacheClient) => Promise<T>): Promise<T | undefined> {
  const redis = cacheClient();
  if (!redis?.isReady) return undefined;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Redis command timed out')), COMMAND_TIMEOUT_MS);
  });
  try {
    return await Promise.race([command(redis), timeout]);
  } catch (error) {
    warn('Redis cache command failed, using the database', error);
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** The value stored under the key, undefined on a miss or when the cache is not available. */
export async function cacheGet<T>(key: string): Promise<T | undefined> {
  const raw = await run((redis) => redis.get(key));
  if (typeof raw !== 'string') return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    warn(`Redis cache holds no JSON under ${key}`, error);
    return undefined;
  }
}

/** Stores the value as JSON, for `cache.ttlSeconds` of the config unless given. */
export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds = config.cache.ttlSeconds,
): Promise<void> {
  await run((redis) =>
    redis.set(key, JSON.stringify(value), { expiration: { type: 'EX', value: ttlSeconds } }),
  );
}

/**
 * Deletes the keys, e.g. after the data behind them changed. False when that was not possible
 * (no cache, Redis down): then the old values stay until their lifetime ends.
 */
export async function cacheDelete(...keys: string[]): Promise<boolean> {
  if (keys.length === 0) return true;
  return (await run((redis) => redis.del(keys))) !== undefined;
}

// Versioned keys: readers put the current version into their keys, a write moves every reader to
// the next version at once. A value a slow reader stores after the write lands on the old version,
// which nobody reads any more. A missing version starts at the clock, never at a number used
// before, so a lost version key cannot bring old values back.

/** Parses a version, undefined unless it is a whole number. */
function toVersion(value: unknown): number | undefined {
  const version = Number(value);
  return Number.isSafeInteger(version) ? version : undefined;
}

/**
 * The current version under the key, created when missing. Undefined when Redis could not answer:
 * then the caller must not use the cache at all, any version it guessed could be an old one.
 */
export async function cacheVersion(key: string): Promise<number | undefined> {
  const start = String(Date.now());
  // One command: create the version if it is missing, and read what was there before
  const value = await run(async (redis) => {
    const previous = await redis.set(key, start, { condition: 'NX', GET: true });
    // nothing before: the version is the one just created
    return previous ?? start;
  });
  return toVersion(value);
}

/** Moves to the next version after a write. Undefined when that was not possible. */
export async function cacheNextVersion(key: string): Promise<number | undefined> {
  // One round trip, run by Redis as a block: create a missing version, then move it on
  const value = await run(async (redis) => {
    const [, next] = await redis
      .multi()
      .set(key, String(Date.now()), { condition: 'NX' })
      .incr(key)
      .exec();
    return next;
  });
  return toVersion(value);
}

/** Closes the connection, on shutdown and at the end of a script. */
export async function closeCache(): Promise<void> {
  const redis = client;
  client = undefined;
  if (!redis) return;
  try {
    // close() waits for running commands, destroy() also stops a reconnect in progress
    if (redis.isReady) await redis.close();
    else redis.destroy();
  } catch {
    // already closed: nothing left to do
  }
}
