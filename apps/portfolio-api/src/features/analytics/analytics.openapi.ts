import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  analyticsSummaryQuerySchema,
  analyticsSummaryResponseSchema,
  recordPageViewSchema,
} from '@portfolio/contracts/analytics';
import { errorResponses, jsonContent, jsonResponse, sessionAuth } from '@server/core/openapi';

export function registerAnalyticsDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: 'post',
    path: '/analytics/page-views',
    tags: ['Analytics'],
    summary: 'Count a page view',
    description:
      'Public, rate limited per IP. Adds one view to the totals of the day; nothing that ' +
      'identifies the visitor is stored. The IP address only serves to look up the country. ' +
      'Views of a signed-in admin and of bots are not counted, the answer is the same.',
    request: { body: jsonContent(recordPageViewSchema) },
    responses: {
      204: { description: 'View received' },
      ...errorResponses(400, 403, 429),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/analytics/summary',
    tags: ['Analytics'],
    security: sessionAuth,
    summary: 'Totals of a period',
    description:
      'Admin only. Views and visits of the last `days` days, today included, with the top ' +
      'pages, referrers, ref sources, countries, devices and languages.',
    request: { query: analyticsSummaryQuerySchema },
    responses: {
      200: jsonResponse('The totals', analyticsSummaryResponseSchema),
      ...errorResponses(400, 401, 403),
    },
  });
}
