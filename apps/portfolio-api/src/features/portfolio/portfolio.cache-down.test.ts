import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The cache reads REDIS_URL when its module loads, so this file loads the whole app anew with a
// Redis that does not answer: nothing listens on port 1. The other files keep the working one.
vi.stubEnv('REDIS_URL', 'redis://localhost:1/1');
vi.resetModules();
const { adminAgent, app, closeConnections, connectCache, logger } =
  await import('../../test/helpers.js');

afterAll(async () => {
  await closeConnections();
  vi.unstubAllEnvs();
});

const l = <T>(de: T, en: T) => ({ de, en });

describe('start page without a reachable Redis', () => {
  it('starts, answers from the database and saves changes', async () => {
    await connectCache();
    const admin = await adminAgent();
    await admin
      .post('/api/v1/portfolio/hero')
      .send({ name: 'Ada Lovelace', roleAccent: l('Frontend', 'Frontend'), role: l('Dev', 'Dev') })
      .expect(201);

    const first = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    await admin.patch('/api/v1/portfolio/hero').send({ name: 'Grace Hopper' }).expect(200);
    const second = await request(app).get('/api/v1/portfolio?lang=de').expect(200);

    expect(first.body.hero.name).toBe('Ada Lovelace');
    expect(second.body.hero.name).toBe('Grace Hopper');
    // a configured cache that is down counts as a miss, not as switched off
    expect(second.headers['x-cache']).toBe('MISS');
  });

  it('warns that a save could not invalidate the cache, without failing the save', async () => {
    const warn = vi.spyOn(logger, 'warn');
    const admin = await adminAgent();

    await admin
      .post('/api/v1/portfolio/hero')
      .send({ name: 'Ada Lovelace', roleAccent: l('Frontend', 'Frontend'), role: l('Dev', 'Dev') })
      .expect(201);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be invalidated'));
    warn.mockRestore();
  });
});
