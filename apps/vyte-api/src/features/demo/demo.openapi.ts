import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { errorResponses, jsonResponse, sessionAuth } from '@server/core/openapi';
import { demoResponseSchema, demoStartResponseSchema } from '@vyte/contracts/demo';
import { DEMO_EVENTS_MAX } from '@vyte/contracts/events-limits';

export function registerDemoDocs(registry: OpenAPIRegistry) {
  const base = { tags: ['Demo'] };

  registry.registerPath({
    ...base,
    method: 'post',
    path: '/demo',
    summary: 'Start a demo account',
    description:
      'Creates an account without email and password and signs it in: the response sets the ' +
      `session cookie. A demo account can create ${DEMO_EVENTS_MAX} event and cannot invite ` +
      'editors or join an event, its event has at most `demo.maxGuests` guests and ' +
      '`demo.maxPhotos` photos, and links in its description are dropped. It is deleted with ' +
      'everything it created after `demo.days` days of the config, or on `DELETE /demo`. 403 ' +
      'while `demo.enabled` is false, 409 while `demo.maxActive` demo accounts exist or ' +
      'someone is signed in already.',
    responses: {
      201: jsonResponse('Demo account created and signed in', demoStartResponseSchema),
      ...errorResponses(403, 409, 429),
    },
  });

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/demo',
    security: sessionAuth,
    summary: 'The demo of the signed-in account',
    description: 'When the demo account is deleted; `demo` is null for a regular account.',
    responses: {
      200: jsonResponse('The demo, or null', demoResponseSchema),
      ...errorResponses(401),
    },
  });

  registry.registerPath({
    ...base,
    method: 'delete',
    path: '/demo',
    security: sessionAuth,
    summary: 'End the demo',
    description:
      'Signs the demo account out and deletes it with everything it created, as its expiry ' +
      'would. Nobody can sign in to it again. 403 for a regular account.',
    responses: {
      204: { description: 'Demo ended and signed out' },
      ...errorResponses(401, 403),
    },
  });
}
