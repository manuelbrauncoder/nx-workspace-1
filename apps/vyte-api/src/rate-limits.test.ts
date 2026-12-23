import { config as baseConfig } from '@server/core/config';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from './config/index.js';

// The limiters read their limits when their routers load, so lower them before the app. Every
// test file has modules of its own; the other files keep the high limits of config/test.json.
// The auth limit belongs to @server/auth and reads the shared settings.
baseConfig.rateLimit.authMaxRequests = 2;
config.rateLimit.rsvpMaxRequests = 2;
config.rateLimit.previewMaxRequests = 2;
config.rateLimit.uploadMaxRequests = 5;
config.rateLimit.demoMaxRequests = 2;
const { app } = await import('./test/helpers.js');

const api = '/api/v1';
// unknown links of the right form: the limiter counts before the route looks them up
const token = 'a'.repeat(43);
const photoId = '6f1c2b0e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';

describe('rate limits', () => {
  it('limits the answers of a guest, not the reading of the invitation', async () => {
    const statuses = [
      (await request(app).put(`${api}/rsvp/${token}`).send({})).status,
      (await request(app).put(`${api}/rsvp/${token}`).send({})).status,
    ];
    const limited = await request(app).put(`${api}/rsvp/${token}`).send({});

    expect(statuses).toEqual([400, 400]);
    expect(limited.status).toBe(429);
    expect(limited.body.error.message).toBe('Too many answers, please try again later');
    await request(app).get(`${api}/rsvp/${token}`).expect(404);
  });

  it('limits the answers through a group link, not the reading of its invitation', async () => {
    const link = `${api}/group-invitations/${token}`;
    await request(app).post(link).send({}).expect(400);
    await request(app).post(link).send({}).expect(400);
    const limited = await request(app).post(link).send({}).expect(429);

    expect(limited.body.error.message).toBe('Too many answers, please try again later');
    await request(app).get(link).expect(404);
    await request(app).get(`${link}/preview`).expect(404);
    await request(app).get(`${link}/preview`).expect(404);
    await request(app).get(`${link}/preview`).expect(429);
  });

  it('limits the preview images of invitations and save-the-dates each on its own', async () => {
    for (let i = 0; i < 2; i++) {
      await request(app).get(`${api}/rsvp/${token}/preview`).expect(404);
    }
    await request(app).get(`${api}/rsvp/${token}/preview`).expect(429);

    for (let i = 0; i < 2; i++) {
      await request(app).get(`${api}/save-the-date/${token}/preview`).expect(404);
    }
    const limited = await request(app).get(`${api}/save-the-date/${token}/preview`).expect(429);
    expect(limited.body.error.message).toBe('Too many requests, please try again later');
  });

  it('counts uploads and deletions over the photo link and the stand against one limit', async () => {
    const statuses = [
      (await request(app).post(`${api}/photos/${token}`)).status,
      (await request(app).delete(`${api}/photos/${token}/${photoId}`)).status,
      (await request(app).post(`${api}/stand/${token}/device`)).status,
      (await request(app).post(`${api}/stand/${token}`)).status,
      (await request(app).delete(`${api}/stand/${token}/${photoId}`)).status,
    ];
    const limited = await request(app).post(`${api}/photos/${token}`);

    expect(statuses).not.toContain(429);
    expect(limited.status).toBe(429);
    expect(limited.body.error.message).toBe('Too many uploads, please try again later');
    await request(app).get(`${api}/photos/${token}`).expect(404);
  });

  it('limits new demo accounts and does not count a closed demo', async () => {
    try {
      config.demo.enabled = false;
      for (let i = 0; i < 3; i++) {
        await request(app).post(`${api}/demo`).expect(403);
      }

      config.demo.enabled = true;
      await request(app).post(`${api}/demo`).expect(201);
      await request(app).post(`${api}/demo`).expect(201);
      const limited = await request(app).post(`${api}/demo`).expect(429);

      expect(limited.body.error.message).toBe('Too many demo accounts, please try again later');
    } finally {
      config.demo.enabled = true;
    }
  });

  it('counts signing up over an editor invite against the auth limit', async () => {
    await request(app).post(`${api}/invites/${token}/sign-up`).send({}).expect(400);
    await request(app).post(`${api}/invites/${token}/sign-up`).send({}).expect(400);

    const limited = await request(app)
      .post(`${api}/auth/sign-in`)
      .send({ email: 'ada@example.com', password: 'correct-horse' })
      .expect(429);

    expect(limited.body.error.message).toBe('Too many attempts, please try again later');
  });
});
