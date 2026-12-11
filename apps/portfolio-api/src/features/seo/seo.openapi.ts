import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { seoInputSchema, seoResponseSchema } from '@portfolio/contracts/seo';
import { errorResponses, jsonContent, jsonResponse, sessionAuth } from '@server/core/openapi';

export function registerSeoDocs(registry: OpenAPIRegistry) {
  const base = { tags: ['SEO'] };

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/seo',
    summary: 'Get the SEO settings',
    description:
      'Public. Title, description and preview image of the start page and the away title of ' +
      'the tab, in both languages. `seo` is `null` until an admin saved the settings.',
    responses: { 200: jsonResponse('The settings', seoResponseSchema) },
  });

  registry.registerPath({
    ...base,
    security: sessionAuth,
    method: 'put',
    path: '/seo',
    summary: 'Save the SEO settings',
    description:
      'Admin only. Replaces the settings as a whole: `ogImage` or `awayTitle` that are not ' +
      'sent are removed. `ogImage` references an uploaded image.',
    request: { body: jsonContent(seoInputSchema) },
    responses: {
      200: jsonResponse('The saved settings', seoResponseSchema),
      ...errorResponses(400, 401, 403),
    },
  });
}
