import {
  pageQuerySchema,
  sectionInputSchemas,
  type SectionKey,
  sectionUpdateSchemas,
} from '@portfolio/contracts/portfolio';
import { isAdmin, requireAdmin } from '@server/auth/auth.middleware';
import { cacheEnabled } from '@server/core/cache';
import { parse } from '@server/core/validate';
import { type Request, type Response, Router } from 'express';
import { createSection, getPage, getPublicPage, updateSection } from './portfolio.service.js';

export const portfolioRouter = Router();

/** Creates the section from the body and answers with it. */
async function addSection(key: SectionKey, req: Request, res: Response) {
  const section = await createSection(key, parse(sectionInputSchemas[key], req.body));
  res.status(201).json({ [key]: section });
}

/** Changes the sent fields of the section and answers with the whole section. */
async function changeSection(key: SectionKey, req: Request, res: Response) {
  const section = await updateSection(key, parse(sectionUpdateSchemas[key], req.body));
  res.json({ [key]: section });
}

// public: the start page; admins also get the draft projects
portfolioRouter.get('/', async (req, res) => {
  const { lang } = parse(pageQuerySchema, req.query);
  const started = performance.now();
  // Admins see the drafts, so their page never comes from the cache nor goes into it.
  const { page, cache } = (await isAdmin(req))
    ? {
        page: await getPage(lang, { includeDrafts: true }),
        cache: cacheEnabled() ? ('bypass' as const) : ('off' as const),
      }
    : await getPublicPage(lang);
  const duration = (performance.now() - started).toFixed(1);

  // Shows where the page came from, in curl and in the Timing tab of the browser's dev tools.
  // Nothing without a Redis URL: then every page comes from the database.
  if (cache !== 'off') {
    res.set('X-Cache', cache.toUpperCase());
    res.set('Server-Timing', `page;dur=${duration};desc="cache ${cache}"`);
  }
  // The answer depends on the session, so no shared cache may keep it and the browser asks again.
  // `vary` appends, the `Vary: Origin` of CORS stays.
  res.set('Cache-Control', 'private, no-cache');
  res.vary('Cookie');
  res.json(page);
});

portfolioRouter.post('/hero', requireAdmin, (req, res) => addSection('hero', req, res));
portfolioRouter.post('/about', requireAdmin, (req, res) => addSection('about', req, res));
portfolioRouter.post('/projects', requireAdmin, (req, res) => addSection('projects', req, res));
portfolioRouter.post('/skills', requireAdmin, (req, res) => addSection('skills', req, res));
portfolioRouter.post('/contact', requireAdmin, (req, res) => addSection('contact', req, res));
portfolioRouter.post('/settings', requireAdmin, (req, res) => addSection('settings', req, res));

portfolioRouter.patch('/hero', requireAdmin, (req, res) => changeSection('hero', req, res));
portfolioRouter.patch('/about', requireAdmin, (req, res) => changeSection('about', req, res));
portfolioRouter.patch('/projects', requireAdmin, (req, res) => changeSection('projects', req, res));
portfolioRouter.patch('/skills', requireAdmin, (req, res) => changeSection('skills', req, res));
portfolioRouter.patch('/contact', requireAdmin, (req, res) => changeSection('contact', req, res));
portfolioRouter.patch('/settings', requireAdmin, (req, res) => changeSection('settings', req, res));
