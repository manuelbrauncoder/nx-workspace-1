import { DrizzleQueryError } from 'drizzle-orm';
import express from 'express';
import { MulterError } from 'multer';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { HttpError, badRequest, notFound } from '../errors';
import { logger } from '../logger';
import { errorHandler } from './error-handler';

/** An app whose only route throws the given error. */
function appThrowing(error: unknown) {
  const app = express();
  app.get('/', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

/** An app with a small JSON body limit, for the errors of express.json(). */
function appWithJsonBody() {
  const app = express();
  app.use(express.json({ limit: '50b' }));
  app.post('/', (req, res) => {
    res.json(req.body);
  });
  app.use(errorHandler);
  return app;
}

let logError: MockInstance;

beforeEach(() => {
  logError = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorHandler', () => {
  it('answers an HttpError with its status, message and details', async () => {
    const details = [{ path: ['title'], message: 'Required' }];

    const res = await request(appThrowing(badRequest('Invalid input', details)))
      .get('/')
      .expect(400);

    expect(res.body).toEqual({ error: { message: 'Invalid input', details } });
    expect(logError).not.toHaveBeenCalled();
  });

  it('leaves out details an HttpError does not have', async () => {
    const res = await request(appThrowing(notFound())).get('/').expect(404);

    expect(res.body).toEqual({ error: { message: 'Not found' } });
  });

  it('answers a file that is too large with 413', async () => {
    const res = await request(appThrowing(new MulterError('LIMIT_FILE_SIZE', 'file')))
      .get('/')
      .expect(413);

    expect(res.body.error.message).toBe('File too large');
  });

  it('answers other upload errors with 400', async () => {
    await request(appThrowing(new MulterError('LIMIT_UNEXPECTED_FILE', 'photo')))
      .get('/')
      .expect(400);
  });

  it('answers malformed JSON with 400', async () => {
    const res = await request(appWithJsonBody())
      .post('/')
      .set('Content-Type', 'application/json')
      .send('{ "title": ')
      .expect(400);

    expect(res.body.error.message).toEqual(expect.any(String));
    expect(logError).not.toHaveBeenCalled();
  });

  it('answers a body over the limit with 413', async () => {
    await request(appWithJsonBody())
      .post('/')
      .send({ title: 'x'.repeat(100) })
      .expect(413);
  });

  it('answers an unknown error with a 500 that tells nothing and logs the error', async () => {
    const error = new Error('connect ECONNREFUSED postgresql://app:secret@db:5432');

    const res = await request(appThrowing(error)).get('/').expect(500);

    expect(res.body).toEqual({ error: { message: 'Internal server error' } });
    expect(res.text).not.toContain('secret');
    expect(logError).toHaveBeenCalledWith({ err: error }, 'Unhandled error');
  });

  it('does not pass on the message of a library error that is not meant for the client', async () => {
    const error = Object.assign(new Error('upstream exploded'), { status: 502, expose: false });

    const res = await request(appThrowing(error)).get('/').expect(500);

    expect(res.body).toEqual({ error: { message: 'Internal server error' } });
  });

  it('logs a failed query without its parameters', async () => {
    const cause = new Error('relation "users" does not exist');
    const query = 'select "id" from "users" where "email" = $1';
    const error = new DrizzleQueryError(query, ['ada@example.com'], cause);

    await request(appThrowing(error)).get('/').expect(500);

    expect(logError).toHaveBeenCalledWith({ err: cause, query }, 'Unhandled error');
    expect(JSON.stringify(logError.mock.calls)).not.toContain('ada@example.com');
  });

  it('keeps the status of a subclass of HttpError', async () => {
    class GoneError extends HttpError {
      constructor() {
        super(410, 'Gone');
      }
    }

    await request(appThrowing(new GoneError())).get('/').expect(410);
  });
});
