import { currentUserId, requireAuth } from '@server/auth/auth.middleware';
import { endSession, sessionCookie, startSession } from '@server/auth/auth.session';
import { conflict, forbidden } from '@server/core/errors';
import { createRateLimit } from '@server/core/middleware/rate-limit';
import { type RequestHandler, Router } from 'express';
import { config } from '../../config/index.js';
import { createDemoAccount, endDemo, getDemo } from './demo.service.js';

export const demoRouter = Router();

/** Read per request, so tests can switch it; a closed demo does not count against the limit. */
const demoOpen: RequestHandler = (_req, _res, next) => {
  if (!config.demo.enabled) throw forbidden('The demo is disabled');
  next();
};

const demoRateLimit = createRateLimit({
  windowMinutes: config.rateLimit.demoWindowMinutes,
  maxRequests: config.rateLimit.demoMaxRequests,
  message: 'Too many demo accounts, please try again later',
});

demoRouter.post('/', demoOpen, demoRateLimit, async (req, res) => {
  // a new session would end the current one, e.g. of a host who pressed the button by mistake
  if (req.session.userId) throw conflict('Sign out before starting a demo');
  const { user, demo } = await createDemoAccount();
  // should this fail, the unused account counts against `maxActive` until the cleanup takes it
  await startSession(req, user.id);
  res.status(201).json({ user, demo });
});

demoRouter.get('/', requireAuth, async (req, res) => {
  res.json({ demo: await getDemo(currentUserId(req)) });
});

// signing out of a demo: nobody can sign in to it again, so it goes right away
demoRouter.delete('/', requireAuth, async (req, res) => {
  await endDemo(currentUserId(req));
  await endSession(req);
  res.clearCookie(sessionCookie.name, sessionCookie.options);
  res.status(204).end();
});
