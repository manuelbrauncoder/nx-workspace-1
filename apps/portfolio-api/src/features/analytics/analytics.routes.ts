import { analyticsSummaryQuerySchema, recordPageViewSchema } from '@portfolio/contracts/analytics';
import { isAdmin, requireAdmin } from '@server/auth/auth.middleware';
import { parse } from '@server/core/validate';
import { Router } from 'express';
import { pageViewsRateLimit } from '../../shared/middleware/rate-limit.js';
import { recordPageView, summarize } from './analytics.service.js';

export const analyticsRouter = Router();

// public: the site reports each page change. Views of a signed-in admin are not counted, the
// answer is the same, so the site does not need to know.
analyticsRouter.post('/page-views', pageViewsRateLimit, async (req, res) => {
  const input = parse(recordPageViewSchema, req.body);
  if (!(await isAdmin(req))) {
    await recordPageView(input, { userAgent: req.get('user-agent'), ip: req.ip });
  }
  res.status(204).end();
});

analyticsRouter.get('/summary', requireAdmin, async (req, res) => {
  const { days } = parse(analyticsSummaryQuerySchema, req.query);
  res.json({ summary: await summarize(days) });
});
