import { seoInputSchema } from '@portfolio/contracts/seo';
import { requireAdmin } from '@server/auth/auth.middleware';
import { parse } from '@server/core/validate';
import { Router } from 'express';
import { getSeo, saveSeo } from './seo.service.js';

export const seoRouter = Router();

// public: every page of the web app needs the away title, the start page title and description
seoRouter.get('/', async (_req, res) => {
  res.json({ seo: await getSeo() });
});

seoRouter.put('/', requireAdmin, async (req, res) => {
  res.json({ seo: await saveSeo(parse(seoInputSchema, req.body)) });
});
