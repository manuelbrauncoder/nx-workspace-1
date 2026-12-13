import { config } from '@server/core/config';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

// The limiter reads its limit when its module loads, so lower it before the app. Every test
// file has modules of its own; the other files keep the high limit of test-config.json.
config.rateLimit.authMaxRequests = 3;
const { app } = await import('./testing/test-app');

const token = 'a'.repeat(43);
const credentials = { email: 'ada@example.com', password: 'correct-horse' };

describe('auth rate limit', () => {
  it('counts sign-up, sign-in and account links against one limit per client', async () => {
    const statuses = [
      (await request(app).post('/auth/sign-up').send({})).status,
      (await request(app).post('/auth/sign-in').send({})).status,
      (await request(app).post(`/auth/account-invites/${token}`).send({})).status,
    ];
    const limited = await request(app).post('/auth/sign-in').send(credentials);

    expect(statuses).not.toContain(429);
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({
      error: { message: 'Too many attempts, please try again later' },
    });
    // reading stays open
    await request(app).get('/auth/me').expect(401);
    await request(app).get(`/auth/account-invites/${token}`).expect(404);
  });
});
