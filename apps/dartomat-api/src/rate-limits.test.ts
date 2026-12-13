import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from './config/index.js';

// The limiter reads its limit when its module loads, so lower it before the app. Every test
// file has modules of its own; the other files keep the high limit of config/test.json.
config.rateLimit.createGameMaxRequests = 2;
const { app } = await import('./test/helpers.js');

describe('rate limits', () => {
  it('limits new games and leaves the other routes open', async () => {
    const statuses = [
      (await request(app).post('/api/v1/games').send({})).status,
      (await request(app).post('/api/v1/games').send({})).status,
    ];
    const limited = await request(app).post('/api/v1/games').send({});

    expect(statuses).toEqual([400, 400]);
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({
      error: { message: 'Too many new games, please try again later' },
    });
    await request(app).get('/health').expect(200);
  });
});
