import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from './config/index.js';

// The limiters read their limits when their module loads, so lower them before the app. Every
// test file has modules of its own; the other files keep the high limits of config/test.json.
config.rateLimit.contactMaxRequests = 2;
config.rateLimit.pageViewsMaxRequests = 2;
const { app } = await import('./test/helpers.js');

describe('rate limits', () => {
  it('limits the messages of the contact form', async () => {
    const statuses = [
      (await request(app).post('/api/v1/contact').send({})).status,
      (await request(app).post('/api/v1/contact').send({})).status,
    ];
    const limited = await request(app).post('/api/v1/contact').send({});

    expect(statuses).toEqual([400, 400]);
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({
      error: { message: 'Too many messages, please try again later' },
    });
  });

  it('limits page views on their own', async () => {
    const statuses = [
      (await request(app).post('/api/v1/analytics/page-views').send({})).status,
      (await request(app).post('/api/v1/analytics/page-views').send({})).status,
    ];
    const limited = await request(app).post('/api/v1/analytics/page-views').send({});

    expect(statuses).not.toContain(429);
    expect(limited.status).toBe(429);
    expect(limited.body.error.message).toBe('Too many page views, please try again later');
  });
});
