import { db } from '@server/core/db/db';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from '../../config/index.js';
import { adminAgent, app, signedUpAgent } from '../../test/helpers.js';
import { addDays, dayIn, deleteOldPageViews } from './analytics.service.js';
import { pageViewCounts } from './analytics.table.js';

const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 Safari/605.1.15';
const MOBILE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';

const entry = { path: '/', entry: true, lang: 'de' } as const;

function view(body: object, userAgent = DESKTOP) {
  return request(app).post('/api/v1/analytics/page-views').set('User-Agent', userAgent).send(body);
}

async function summary(days?: number) {
  const admin = await adminAgent();
  const res = await admin
    .get('/api/v1/analytics/summary')
    .query(days ? { days } : {})
    .expect(200);
  return res.body.summary;
}

describe('analytics', () => {
  it('counts views and visits of today', async () => {
    await view(entry).expect(204);
    await view({ ...entry, path: '/imprint', entry: false }).expect(204);
    await view(entry).expect(204);

    const totals = await summary(7);
    expect(totals).toMatchObject({ days: 7, views: 3, visits: 2 });
    expect(totals.daily).toHaveLength(7);
    expect(totals.daily.at(-1)).toEqual({
      day: dayIn(config.analytics.timeZone),
      views: 3,
      visits: 2,
    });
    expect(totals.daily[0]).toMatchObject({ views: 0, visits: 0 });
    expect(totals.pages).toEqual([
      { path: '/', views: 2 },
      { path: '/imprint', views: 1 },
    ]);
  });

  it('keeps referrer and ref of an entry only', async () => {
    await view({ ...entry, referrer: 'www.linkedin.com', ref: 'application' }).expect(204);
    await view({ ...entry, ref: 'application' }).expect(204);
    await view(entry).expect(204);
    // a later page of the visit does not bring its own source
    await view({ ...entry, entry: false, referrer: 'example.com', ref: 'cv' }).expect(204);

    const totals = await summary();
    expect(totals.referrers).toEqual([
      { source: null, visits: 2 },
      { source: 'linkedin', visits: 1 },
    ]);
    expect(totals.refs).toEqual([{ ref: 'application', visits: 2 }]);
  });

  it('keeps only the source of a referrer, never a company host', async () => {
    await view({ ...entry, referrer: 'jira.firma-x.de' }).expect(204);
    await view({ ...entry, referrer: 'webmail.firma-x.de' }).expect(204);
    await view({ ...entry, referrer: 'google.de' }).expect(204);

    expect((await summary()).referrers).toEqual([
      { source: 'other', visits: 2 },
      { source: 'google', visits: 1 },
    ]);
  });

  it('tells devices and languages apart', async () => {
    await view(entry, MOBILE).expect(204);
    await view(entry, MOBILE).expect(204);
    await view({ ...entry, lang: 'en' }).expect(204);

    const totals = await summary();
    expect(totals.devices).toEqual([
      { device: 'mobile', visits: 2 },
      { device: 'desktop', visits: 1 },
    ]);
    expect(totals.languages).toEqual([
      { lang: 'de', visits: 2 },
      { lang: 'en', visits: 1 },
    ]);
    // no country database in the tests
    expect(totals.countries).toEqual([{ country: null, visits: 3 }]);
  });

  it('does not count a signed-in admin, but signed-in users', async () => {
    const admin = await adminAgent();
    await admin
      .post('/api/v1/analytics/page-views')
      .set('User-Agent', DESKTOP)
      .send(entry)
      .expect(204);
    const user = await signedUpAgent('ada@example.com');
    await user
      .post('/api/v1/analytics/page-views')
      .set('User-Agent', DESKTOP)
      .send(entry)
      .expect(204);

    expect((await summary()).views).toBe(1);
  });

  it('does not count bots or requests without a user agent', async () => {
    await view(
      entry,
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    ).expect(204);
    await view(entry, 'Mozilla/5.0 HeadlessChrome/131.0.0.0 Safari/537.36').expect(204);
    await request(app).post('/api/v1/analytics/page-views').send(entry).expect(204);

    expect((await summary()).views).toBe(0);
  });

  it('rejects views that do not match the format', async () => {
    await view({ ...entry, path: 'no-slash' }).expect(400);
    await view({ ...entry, path: '/Projekte?x=1' }).expect(400);
    // only the pages the site counts
    await view({ ...entry, path: '/admin' }).expect(400);
    await view({ ...entry, path: '/visit-cheap-pills' }).expect(400);
    await view({ ...entry, path: `/${'a'.repeat(200)}` }).expect(400);
    await view({ ...entry, ref: 'Firma X' }).expect(400);
    await view({ ...entry, ref: 'a'.repeat(41) }).expect(400);
    await view({ ...entry, referrer: 'https://example.com/page' }).expect(400);
    await view({ ...entry, lang: 'fr' }).expect(400);
    await view({ path: '/', lang: 'de' }).expect(400);

    expect((await summary()).views).toBe(0);
  });

  // 10000 requests per window in the test config, so the test checks the limiter is in place
  it('limits page views per IP', async () => {
    const res = await view(entry).expect(204);

    expect(res.headers['ratelimit-policy']).toContain(`q=${config.rateLimit.pageViewsMaxRequests}`);
  });

  it('rejects views sent from another site', async () => {
    await view(entry).set('Origin', 'https://evil.example.com').expect(403);

    expect((await summary()).views).toBe(0);
  });

  it('sets day, country and count itself', async () => {
    await view({ ...entry, views: 1000, day: '2020-01-01', country: 'XX' }).expect(204);

    const totals = await summary(7);
    expect(totals.views).toBe(1);
    expect(totals.daily.at(-1).views).toBe(1);
    expect(totals.countries).toEqual([{ country: null, visits: 1 }]);
  });

  // 20 combinations a day in the test config
  it('stops keeping new sources once the day is full', async () => {
    for (let index = 0; index < config.analytics.maxRowsPerDay; index++) {
      await view({ ...entry, ref: `ref-${index}` }).expect(204);
    }
    await view({ ...entry, ref: 'one-too-many', referrer: 'spam.example' }).expect(204);
    // a source counted earlier that day keeps counting
    await view({ ...entry, ref: 'ref-0' }).expect(204);

    const totals = await summary();
    expect(totals.visits).toBe(config.analytics.maxRowsPerDay + 2);
    expect(totals.refs).toContainEqual({ ref: 'ref-0', visits: 2 });
    expect(totals.refs.map((row: { ref: string }) => row.ref)).not.toContain('one-too-many');
    expect(totals.referrers).toEqual([
      { source: null, visits: config.analytics.maxRowsPerDay + 2 },
    ]);
  });

  it('deletes days older than the retention', async () => {
    const today = dayIn(config.analytics.timeZone);
    const row = { path: '/', entry: true, device: 'desktop', lang: 'de', views: 1 } as const;
    await db.insert(pageViewCounts).values([
      { ...row, day: addDays(today, -config.analytics.retentionDays - 1) },
      { ...row, day: addDays(today, -config.analytics.retentionDays) },
    ]);

    await deleteOldPageViews(today);

    const left = await db.select({ day: pageViewCounts.day }).from(pageViewCounts);
    expect(left).toEqual([{ day: addDays(today, -config.analytics.retentionDays) }]);
  });

  it('shows the totals to admins only', async () => {
    await request(app).get('/api/v1/analytics/summary').expect(401);
    const user = await signedUpAgent('ada@example.com');
    await user.get('/api/v1/analytics/summary').expect(403);
  });

  it('offers fixed periods and 30 days by default', async () => {
    expect((await summary()).daily).toHaveLength(30);
    expect((await summary(365)).daily).toHaveLength(365);

    const admin = await adminAgent();
    await admin.get('/api/v1/analytics/summary?days=12').expect(400);
    await admin.get('/api/v1/analytics/summary?days=abc').expect(400);
  });
});
