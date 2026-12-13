import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger, redactTokens, serializeRequest } from './logger';

/** 32 random bytes in base64url, the form of a token link. */
const token = 'q1W2e3R4t5Y6u7I8o9P0a1S2d3F4g5H6j7K8l9Z0x1C';
const uuid = '6f1c2b0e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';

describe('redactTokens', () => {
  it('masks a token segment and keeps ids readable', () => {
    expect(redactTokens(`/rsvp/${token}/images/${uuid}`)).toBe(`/rsvp/[token]/images/${uuid}`);
  });

  it('masks a token with something stuck to it', () => {
    expect(redactTokens(`/rsvp/${token}.`)).toBe('/rsvp/[token].');
  });

  it('masks a percent-encoded token', () => {
    const encoded = token.replace('_', '%5F').replace('W', '%57');

    expect(redactTokens(`/rsvp/${encoded}`)).toBe('/rsvp/[token]');
  });

  it('masks a token even when the path cannot be decoded', () => {
    expect(redactTokens(`/rsvp/${token}?q=%E0%A4%A`)).toBe('/rsvp/[token]?q=%E0%A4%A');
  });

  it('keeps shorter segments', () => {
    expect(redactTokens('/events/abc/guests')).toBe('/events/abc/guests');
  });
});

describe('serializeRequest', () => {
  it('masks tokens in the url and the route params and keeps the rest', () => {
    const serialized = serializeRequest({
      method: 'PUT',
      url: `/api/v1/rsvp/${token}`,
      params: { token, imageId: uuid, page: 2 },
    });

    expect(serialized).toEqual({
      method: 'PUT',
      url: '/api/v1/rsvp/[token]',
      params: { token: '[token]', imageId: uuid, page: 2 },
    });
  });

  it('leaves a request without url and params as it is', () => {
    expect(serializeRequest({ method: 'GET' })).toEqual({ method: 'GET' });
  });
});

describe('logger', () => {
  let lines: string[];
  let level: string;

  beforeEach(() => {
    level = logger.level;
    logger.level = 'info';
    lines = [];
    // the destination pino writes each line to
    const stream = (logger as unknown as Record<symbol, { write(line: string): boolean }>)[
      pino.symbols.streamSym
    ]!;
    vi.spyOn(stream, 'write').mockImplementation((line: string) => {
      lines.push(line);
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    logger.level = level;
  });

  it('hides the session cookie, the referer, a new cookie and redirect targets', () => {
    logger.info(
      {
        req: {
          headers: {
            cookie: 'sid=s%3Asecret-session',
            referer: `https://example.com/rsvp/${token}`,
            'user-agent': 'test',
          },
        },
        res: {
          headers: {
            'set-cookie': ['sid=s%3Anew-session; HttpOnly'],
            location: `/sign-in?returnUrl=/invites/${token}`,
          },
        },
      },
      'request completed',
    );

    const entry = JSON.parse(lines[0]!);
    expect(entry.req.headers).toEqual({
      cookie: '[Redacted]',
      referer: '[Redacted]',
      'user-agent': 'test',
    });
    expect(entry.res.headers).toEqual({ 'set-cookie': '[Redacted]', location: '[Redacted]' });
    expect(lines[0]).not.toContain('secret-session');
    expect(lines[0]).not.toContain(token);
  });

  it('hides the detail of a database error, which can quote a row', () => {
    const error = Object.assign(new Error('duplicate key value violates unique constraint'), {
      detail: 'Key (email)=(ada@example.com) already exists.',
      code: '23505',
    });

    logger.error({ err: error }, 'Unhandled error');

    const entry = JSON.parse(lines[0]!);
    expect(entry.err).toMatchObject({ code: '23505', detail: '[Redacted]' });
    expect(lines[0]).not.toContain('ada@example.com');
  });
});
