import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cacheDelete,
  cacheEnabled,
  cacheGet,
  cacheNextVersion,
  cacheSet,
  cacheVersion,
  closeCache,
  connectCache,
} from './cache';
import { config } from './config';
import { clearTestCache, closeTestCache, testCache } from './testing/cache';

// Needs Redis on localhost:6379 (`docker compose up -d`), the tests use database 15.

beforeAll(async () => {
  await connectCache();
});

beforeEach(async () => {
  await clearTestCache();
});

afterAll(async () => {
  await closeCache();
  await closeTestCache();
});

describe('cache', () => {
  it('stores a value as JSON and reads it back', async () => {
    await cacheSet('page:de', { title: 'Hallo', items: [1, 2] });

    expect(await cacheGet('page:de')).toEqual({ title: 'Hallo', items: [1, 2] });
    expect(await (await testCache()).get('page:de')).toBe('{"title":"Hallo","items":[1,2]}');
  });

  it('keeps a value for cache.ttlSeconds of the config, or for the given time', async () => {
    await cacheSet('default', 1);
    await cacheSet('short', 1, 30);

    const redis = await testCache();
    const ttl = await redis.ttl('default');
    expect(ttl).toBeGreaterThan(config.cache.ttlSeconds - 5);
    expect(ttl).toBeLessThanOrEqual(config.cache.ttlSeconds);
    expect(await redis.ttl('short')).toBeLessThanOrEqual(30);
  });

  it('answers a miss with undefined', async () => {
    expect(await cacheGet('missing')).toBeUndefined();
  });

  it('deletes keys', async () => {
    await cacheSet('a', 1);
    await cacheSet('b', 2);
    await cacheSet('c', 3);

    expect(await cacheDelete('a', 'b')).toBe(true);
    expect(await cacheDelete()).toBe(true);

    expect(await cacheGet('a')).toBeUndefined();
    expect(await cacheGet('b')).toBeUndefined();
    expect(await cacheGet('c')).toBe(3);
  });

  it('starts a version at the clock, keeps it, and moves it on by one', async () => {
    const before = Date.now();
    const version = await cacheVersion('version');

    expect(version).toBeGreaterThanOrEqual(before);
    expect(await cacheVersion('version')).toBe(version);
    expect(await cacheNextVersion('version')).toBe(version! + 1);
    expect(await cacheVersion('version')).toBe(version! + 1);
  });

  it('starts a lost version anew from the clock, never at a number used before', async () => {
    await (await testCache()).set('version', '5');
    expect(await cacheNextVersion('version')).toBe(6);

    await (await testCache()).del('version');

    expect(await cacheNextVersion('version')).toBeGreaterThan(Date.now() - 60_000);
  });

  it('answers no version for a value that is not a number', async () => {
    await (await testCache()).set('version', 'abc');

    expect(await cacheVersion('version')).toBeUndefined();
  });

  it('treats a value that is no JSON as a miss', async () => {
    await (await testCache()).set('broken', '{ "title": ');

    expect(await cacheGet('broken')).toBeUndefined();
  });
});

describe('cache without Redis', () => {
  /** The cache module with fresh config and client, as a process with these variables has it. */
  async function loadCache(redisUrl: string) {
    vi.stubEnv('REDIS_URL', redisUrl);
    vi.resetModules();
    return import('./cache');
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is off without REDIS_URL: reads miss, writes do nothing', async () => {
    const cache = await loadCache('');

    await cache.connectCache();
    await cache.cacheSet('page:de', { title: 'Hallo' });

    expect(cache.cacheEnabled()).toBe(false);
    expect(await cache.cacheGet('page:de')).toBeUndefined();
    await cache.closeCache();
  });

  it('fails open when Redis is unreachable: no error, every read is a miss', async () => {
    // nothing listens on port 1
    const cache = await loadCache('redis://localhost:1/15');

    await cache.connectCache();
    await cache.cacheSet('page:de', { title: 'Hallo' });

    expect(cache.cacheEnabled()).toBe(true);
    expect(await cache.cacheGet('page:de')).toBeUndefined();
    // false: the caller knows the old value may stay
    expect(await cache.cacheDelete('page:de')).toBe(false);
    expect(await cache.cacheVersion('version')).toBeUndefined();
    expect(await cache.cacheNextVersion('version')).toBeUndefined();
    await cache.closeCache();
  });

  it('is on in the tests of this lib', () => {
    expect(cacheEnabled()).toBe(true);
  });
});
