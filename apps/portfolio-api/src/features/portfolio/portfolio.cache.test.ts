import { testCache } from '@server/core/testing/cache';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { config } from '../../config/index.js';
import { adminAgent, app, logger, uploadedMediaId } from '../../test/helpers.js';

const l = <T>(de: T, en: T) => ({ de, en });

const hero = {
  name: 'Ada Lovelace',
  roleAccent: l('Frontend', 'Frontend'),
  role: l('Entwicklerin', 'Developer'),
};

/** Keys of cached pages in the cache database of the tests, without the version. */
async function cachedKeys(): Promise<string[]> {
  const keys = await (await testCache()).keys('portfolio:page:v*');
  return keys.filter((key) => key !== 'portfolio:page:version').sort();
}

/** The version of the cached page, each save of a section moves it on by one. */
async function pageVersion(): Promise<number> {
  return Number(await (await testCache()).get('portfolio:page:version'));
}

describe('cache of the start page', () => {
  it('reads the page from the database once, then from the cache', async () => {
    await (await adminAgent()).post('/api/v1/portfolio/hero').send(hero).expect(201);

    const first = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    const second = await request(app).get('/api/v1/portfolio?lang=de').expect(200);

    expect(first.headers['x-cache']).toBe('MISS');
    expect(first.headers['server-timing']).toMatch(/^page;dur=\d+(\.\d)?;desc="cache miss"$/);
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.headers['server-timing']).toContain('desc="cache hit"');
    expect(second.body).toEqual(first.body);
    expect(second.body.hero.role).toBe('Entwicklerin');
    // the browser still asks again on every visit, only Redis keeps the page
    expect(second.headers['cache-control']).toBe('private, no-cache');
  });

  it('keeps each language and the page with both languages under a key of its own', async () => {
    await (await adminAgent()).post('/api/v1/portfolio/hero').send(hero).expect(201);

    for (const query of ['', '?lang=de', '?lang=en']) {
      await request(app).get(`/api/v1/portfolio${query}`).expect(200);
    }

    const version = await pageVersion();
    expect(await cachedKeys()).toEqual([
      `portfolio:page:v${version}:all`,
      `portfolio:page:v${version}:de`,
      `portfolio:page:v${version}:en`,
    ]);
    const ttl = await (await testCache()).ttl(`portfolio:page:v${version}:de`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(config.cache.ttlSeconds);
    const en = await request(app).get('/api/v1/portfolio?lang=en').expect(200);
    expect(en.headers['x-cache']).toBe('HIT');
    expect(en.body.hero.role).toBe('Developer');
  });

  it('moves every cached variant to a new version when a section changes', async () => {
    const admin = await adminAgent();
    await admin.post('/api/v1/portfolio/hero').send(hero).expect(201);
    for (const query of ['', '?lang=de', '?lang=en']) {
      await request(app).get(`/api/v1/portfolio${query}`).expect(200);
    }
    const before = await pageVersion();

    await admin.patch('/api/v1/portfolio/hero').send({ name: 'Grace Hopper' }).expect(200);

    expect(await pageVersion()).toBe(before + 1);
    for (const query of ['', '?lang=de', '?lang=en']) {
      const next = await request(app).get(`/api/v1/portfolio${query}`).expect(200);
      expect(next.headers['x-cache']).toBe('MISS');
      expect(next.body.hero.name).toBe('Grace Hopper');
    }
  });

  it('ignores a page a slow request stores for the version before a save', async () => {
    const admin = await adminAgent();
    await admin.post('/api/v1/portfolio/hero').send(hero).expect(201);
    const old = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    const before = await pageVersion();

    // A visitor read the version and the old page from the database, then the admin saved, then
    // the visitor stores what it read. Deleting the keys would let this hide the change for an
    // hour; with versions it lands where nobody reads.
    await admin.patch('/api/v1/portfolio/hero').send({ name: 'Grace Hopper' }).expect(200);
    await (await testCache()).set(`portfolio:page:v${before}:de`, JSON.stringify(old.body));

    const next = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(next.headers['x-cache']).toBe('MISS');
    expect(next.body.hero.name).toBe('Grace Hopper');
  });

  it('hides a project from visitors as soon as the admin unpublishes it', async () => {
    const admin = await adminAgent();
    const id = await uploadedMediaId(admin);
    const item = {
      title: 'Kochwelt',
      description: l('<p>Hallo</p>', '<p>Hello</p>'),
      stack: ['Angular'],
      images: [{ id, alt: l('Bild', 'Image') }],
    };
    await admin
      .post('/api/v1/portfolio/projects')
      .send({
        headline: l('Projekte', 'Projects'),
        description: l('Arbeit', 'Work'),
        items: [item],
      })
      .expect(201);
    await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    const cached = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(cached.headers['x-cache']).toBe('HIT');
    expect(cached.body.projects.items).toHaveLength(1);

    await admin
      .patch('/api/v1/portfolio/projects')
      .send({ items: [{ ...item, published: false }] })
      .expect(200);

    const page = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(page.body.projects.items).toEqual([]);
  });

  it('never serves the old page after a save whose invalidation Redis did not take', async () => {
    const warn = vi.spyOn(logger, 'warn');
    const admin = await adminAgent();
    await admin.post('/api/v1/portfolio/hero').send(hero).expect(201);
    await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    const redis = await testCache();

    // Redis keeps the old page but refuses the invalidation, as during a short outage. Then it
    // answers everything again: the old version and its page are still there.
    await redis.sendCommand(['ACL', 'SETUSER', 'default', '-incr']);
    try {
      await admin.patch('/api/v1/portfolio/hero').send({ name: 'Grace Hopper' }).expect(200);
    } finally {
      await redis.sendCommand(['ACL', 'SETUSER', 'default', '+@all']);
    }
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be invalidated'));
    warn.mockRestore();

    // The next request makes up the invalidation before it reads the cache.
    const next = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(next.headers['x-cache']).toBe('MISS');
    expect(next.body.hero.name).toBe('Grace Hopper');
    const cached = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(cached.headers['x-cache']).toBe('HIT');
    expect(cached.body.hero.name).toBe('Grace Hopper');
  });

  it('invalidates the cached page when a section is created', async () => {
    const admin = await adminAgent();
    const before = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(before.body.hero).toBeNull();

    await admin.post('/api/v1/portfolio/hero').send(hero).expect(201);

    const after = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(after.headers['x-cache']).toBe('MISS');
    expect(after.body.hero.name).toBe('Ada Lovelace');
  });

  it('keeps a failed change from touching the cache', async () => {
    const admin = await adminAgent();
    await admin.post('/api/v1/portfolio/hero').send(hero).expect(201);
    await request(app).get('/api/v1/portfolio?lang=de').expect(200);

    await admin
      .patch('/api/v1/portfolio/about')
      .send({ headline: l('Über', 'About') })
      .expect(404);

    const page = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(page.headers['x-cache']).toBe('HIT');
  });

  it('never serves the page with drafts from the cache nor stores it there', async () => {
    const admin = await adminAgent();
    const id = await uploadedMediaId(admin);
    const item = (title: string, published: boolean) => ({
      title,
      description: l('<p>Hallo</p>', '<p>Hello</p>'),
      stack: ['Angular'],
      images: [{ id, alt: l('Bild', 'Image') }],
      published,
    });
    await admin
      .post('/api/v1/portfolio/projects')
      .send({
        headline: l('Projekte', 'Projects'),
        description: l('Meine Arbeit', 'My work'),
        items: [item('Public', true), item('Draft', false)],
      })
      .expect(201);
    const titles = (res: request.Response) =>
      res.body.projects.items.map((project: { title: string }) => project.title);

    // the admin asks first: the page with the draft must not end up in the cache
    const own = await admin.get('/api/v1/portfolio?lang=de').expect(200);
    expect(own.headers['x-cache']).toBe('BYPASS');
    expect(titles(own)).toEqual(['Public', 'Draft']);
    expect(await cachedKeys()).toEqual([]);

    const guest = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(guest.headers['x-cache']).toBe('MISS');
    expect(titles(guest)).toEqual(['Public']);

    // and the admin does not get the cached public page without the draft
    const ownAgain = await admin.get('/api/v1/portfolio?lang=de').expect(200);
    expect(ownAgain.headers['x-cache']).toBe('BYPASS');
    expect(titles(ownAgain)).toEqual(['Public', 'Draft']);

    const guestAgain = await request(app).get('/api/v1/portfolio?lang=de').expect(200);
    expect(guestAgain.headers['x-cache']).toBe('HIT');
    expect(titles(guestAgain)).toEqual(['Public']);
  });
});
