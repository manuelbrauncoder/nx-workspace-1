import { seoInputSchema } from '@portfolio/contracts/seo';
import { isAdmin, requireAdmin } from '@server/auth/auth.middleware';
import { parse } from '@server/core/validate';
import { Router } from 'express';
import { getSeo, saveSeo } from './seo.service.js';

export const seoRouter = Router();

// public: every page of the web app needs the away title, the start page title and description;
// a switched off console greeting is a draft, only admins get it
seoRouter.get('/', async (req, res) => {
  const seo = await getSeo({ includeDisabledConsole: await isAdmin(req) });
  // The answer depends on the session, so no shared cache may keep it and the browser asks again.
  // `vary` appends, the `Vary: Origin` of CORS stays.
  res.set('Cache-Control', 'private, no-cache');
  res.vary('Cookie');
  res.json({ seo });
});

seoRouter.put('/', requireAdmin, async (req, res) => {
  res.json({ seo: await saveSeo(parse(seoInputSchema, req.body)) });
});
