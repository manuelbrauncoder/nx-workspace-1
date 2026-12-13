import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { notFound } from '../errors';
import { errorHandler } from './error-handler';
import { createRateLimit } from './rate-limit';

const message = 'Too many requests, please try again later';

/**
 * An app with the limiter in front of `/ok` and `/missing` (a 404). It trusts one proxy, so
 * `X-Forwarded-For` stands for the client IP.
 */
function limitedApp(limiter: RequestHandler) {
  const app = express();
  app.set('trust proxy', 1);
  app.get('/ok', limiter, (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/missing', limiter, () => {
    throw notFound();
  });
  app.use(errorHandler);
  return app;
}

const from = (ip: string) => ({ 'X-Forwarded-For': ip });

describe('createRateLimit', () => {
  it('answers 429 in the usual error shape once the limit is used up', async () => {
    const app = limitedApp(createRateLimit({ windowMinutes: 10, maxRequests: 2, message }));

    await request(app).get('/ok').set(from('203.0.113.1')).expect(200);
    await request(app).get('/ok').set(from('203.0.113.1')).expect(200);
    const res = await request(app).get('/ok').set(from('203.0.113.1')).expect(429);

    expect(res.body).toEqual({ error: { message } });
  });

  it('counts failed requests too', async () => {
    const app = limitedApp(createRateLimit({ windowMinutes: 10, maxRequests: 2, message }));

    await request(app).get('/missing').set(from('203.0.113.1')).expect(404);
    await request(app).get('/missing').set(from('203.0.113.1')).expect(404);
    await request(app).get('/ok').set(from('203.0.113.1')).expect(429);
  });

  it('counts every client IP on its own', async () => {
    const app = limitedApp(createRateLimit({ windowMinutes: 10, maxRequests: 1, message }));

    await request(app).get('/ok').set(from('203.0.113.1')).expect(200);
    await request(app).get('/ok').set(from('203.0.113.1')).expect(429);
    await request(app).get('/ok').set(from('203.0.113.2')).expect(200);
  });

  it('keeps a count of its own for every limiter', async () => {
    const first = createRateLimit({ windowMinutes: 10, maxRequests: 1, message });
    const second = createRateLimit({ windowMinutes: 10, maxRequests: 1, message });
    const app = express();
    app.get('/first', first, (_req, res) => {
      res.end();
    });
    app.get('/second', second, (_req, res) => {
      res.end();
    });

    await request(app).get('/first').expect(200);
    await request(app).get('/first').expect(429);
    await request(app).get('/second').expect(200);
  });

  it('sends the standard headers with the window in seconds and no legacy ones', async () => {
    const app = limitedApp(createRateLimit({ windowMinutes: 10, maxRequests: 5, message }));

    const res = await request(app).get('/ok').set(from('203.0.113.1')).expect(200);

    expect(res.headers['ratelimit-policy']).toMatch(/q=5; w=600/);
    expect(res.headers['ratelimit']).toMatch(/r=4/);
    expect(res.headers['x-ratelimit-limit']).toBeUndefined();
  });
});
