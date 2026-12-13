import { createClient } from 'redis';
import { config } from '../config';

type TestClient = ReturnType<typeof createClient>;

let client: TestClient | undefined;

/**
 * A connection of its own to the cache database of the tests, for clearing it and for looking
 * at what the app stored. Fails loudly when Redis is not running, unlike the app's cache.
 */
export async function testCache(): Promise<TestClient> {
  if (!config.redisUrl) throw new Error('REDIS_URL is not set for the tests');
  // the tests empty this database, never one of a running app
  if (config.nodeEnv !== 'test') throw new Error('The test cache is only for NODE_ENV=test');
  if (!client) {
    client = createClient({ url: config.redisUrl });
    await client.connect();
  }
  return client;
}

/** Empties the cache database, e.g. before each test. */
export async function clearTestCache(): Promise<void> {
  await (await testCache()).flushDb();
}

export async function closeTestCache(): Promise<void> {
  await client?.close();
  client = undefined;
}
