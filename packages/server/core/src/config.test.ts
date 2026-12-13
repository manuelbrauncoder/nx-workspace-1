import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { z } from 'zod';

const dir = mkdtempSync(path.join(tmpdir(), 'server-core-config-'));

/** A complete file without the keys that have a default. */
const file = {
  port: 3000,
  logLevel: 'silent',
  trustProxy: 1,
  cors: { origins: ['https://example.com/'] },
  session: { cookieName: 'sid', maxAgeDays: 7, secureCookie: true },
  rateLimit: { authWindowMinutes: 15, authMaxRequests: 10 },
  admin: { email: 'admin@example.com', password: 'a-long-admin-password' },
  docs: { enabled: false },
};

/**
 * Writes the file, points CONFIG_PATH at it and imports config.ts anew, which reads both on
 * import. A string is written as it is, to test a broken file.
 */
async function loadConfig(content: unknown, env: Record<string, string> = {}) {
  const configPath = path.join(dir, `${randomUUID()}.json`);
  writeFileSync(configPath, typeof content === 'string' ? content : JSON.stringify(content));
  vi.stubEnv('CONFIG_PATH', configPath);
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.resetModules();
  return import('./config');
}

let consoleError: MockInstance;

beforeEach(() => {
  // An invalid config prints why and ends the process; here it throws instead.
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`process.exit(${code})`);
  });
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('config', () => {
  it('reads the file and the environment variables into a frozen object', async () => {
    const { config } = await loadConfig(file);

    expect(config).toMatchObject({
      port: 3000,
      trustProxy: 1,
      session: file.session,
      nodeEnv: 'test',
      databaseUrl: 'postgresql://app:app@localhost:5432/unused',
      sessionSecret: 'test-session-secret-at-least-32-characters',
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('writes the origins as browsers send them, without a trailing slash', async () => {
    const { config } = await loadConfig(file);

    expect(config.cors.origins).toEqual(['https://example.com']);
  });

  it('gives keys added later a default, so the file of a running deployment stays valid', async () => {
    const { config } = await loadConfig(file);

    expect(config.auth).toEqual({ signUpEnabled: true });
    expect(config.uploads).toEqual({ dir: './uploads', maxFileSizeMb: 10, maxImageWidth: 2000 });
  });

  it('leaves the cache off without REDIS_URL, also when it is empty', async () => {
    const { config } = await loadConfig(file, { REDIS_URL: '' });

    expect(config.redisUrl).toBeUndefined();
    expect(config.cache).toEqual({ ttlSeconds: 3600 });
  });

  it('reads REDIS_URL and the lifetime of the cache', async () => {
    const { config } = await loadConfig(
      { ...file, cache: { ttlSeconds: 60 } },
      { REDIS_URL: 'redis://:secret@redis:6379/1' },
    );

    expect(config.redisUrl).toBe('redis://:secret@redis:6379/1');
    expect(config.cache).toEqual({ ttlSeconds: 60 });
  });

  it('ends the process for a REDIS_URL that cannot be parsed, without printing it', async () => {
    // a password with an unencoded slash, as `openssl rand -base64` makes them
    await expect(loadConfig(file, { REDIS_URL: 'redis://:sec/ret@redis:6379/1' })).rejects.toThrow(
      'process.exit(1)',
    );

    const message = String(consoleError.mock.calls[0]?.[0]);
    expect(message).toContain('percent-encode');
    expect(message).not.toContain('sec/ret');
  });

  it('ends the process for a REDIS_URL that is no Redis URL, without printing it', async () => {
    await expect(loadConfig(file, { REDIS_URL: 'http://:secret@redis:6379/1' })).rejects.toThrow(
      'process.exit(1)',
    );

    const message = String(consoleError.mock.calls[0]?.[0]);
    expect(message).toContain('REDIS_URL');
    expect(message).not.toContain('secret');
  });

  it('ends the process with the path and the field of an invalid value', async () => {
    await expect(loadConfig({ ...file, port: 'eighty' })).rejects.toThrow('process.exit(1)');

    const message = String(consoleError.mock.calls[0]?.[0]);
    expect(message).toContain('Invalid configuration');
    expect(message).toContain('.json');
    expect(message).toContain('port');
  });

  it('ends the process when a required key is missing', async () => {
    await expect(loadConfig({ ...file, admin: undefined })).rejects.toThrow('process.exit(1)');
    expect(String(consoleError.mock.calls[0]?.[0])).toContain('admin');
  });

  it('ends the process when the file is not valid JSON', async () => {
    await expect(loadConfig('{ "port": ')).rejects.toThrow('process.exit(1)');
    expect(String(consoleError.mock.calls[0]?.[0])).toContain('cannot read');
  });

  it('ends the process when the session secret is too short', async () => {
    await expect(loadConfig(file, { SESSION_SECRET: 'short' })).rejects.toThrow('process.exit(1)');

    const message = String(consoleError.mock.calls[0]?.[0]);
    expect(message).toContain('environment variables');
    expect(message).toContain('SESSION_SECRET');
  });
});

describe('extendConfig', () => {
  it('adds the keys of the app and its environment variables under env', async () => {
    const { extendConfig } = await loadConfig(
      { ...file, mail: { from: 'site@example.com' } },
      { SMTP_PASSWORD: 'secret' },
    );

    const config = extendConfig(
      { mail: z.object({ from: z.email() }) },
      { SMTP_PASSWORD: z.string() },
    );

    expect(config.mail).toEqual({ from: 'site@example.com' });
    expect(config.env).toEqual({ SMTP_PASSWORD: 'secret' });
    expect(config.port).toBe(3000);
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('merges a key the shared settings have too, one level deep', async () => {
    const uploads = { dir: './files', maxFileSizeMb: 2, maxImageWidth: 800, maxImagesPerNote: 3 };
    const { config: base, extendConfig } = await loadConfig({ ...file, uploads });

    const config = extendConfig({
      uploads: z.object({ maxImagesPerNote: z.number().int().positive() }),
    });

    expect(config.uploads).toEqual(uploads);
    // the shared settings stay as the libs read them
    expect(base.uploads).toEqual({ dir: './files', maxFileSizeMb: 2, maxImageWidth: 800 });
  });

  it('ends the process when a key of the app is invalid', async () => {
    const { extendConfig } = await loadConfig({ ...file, mail: { from: 'not-an-email' } });

    expect(() => extendConfig({ mail: z.object({ from: z.email() }) })).toThrow('process.exit(1)');
    expect(String(consoleError.mock.calls[0]?.[0])).toContain('mail');
  });

  it('ends the process when an environment variable of the app is missing', async () => {
    const { extendConfig } = await loadConfig(file);

    expect(() => extendConfig({}, { SMTP_PASSWORD: z.string() })).toThrow('process.exit(1)');
    expect(String(consoleError.mock.calls[0]?.[0])).toContain('SMTP_PASSWORD');
  });
});
