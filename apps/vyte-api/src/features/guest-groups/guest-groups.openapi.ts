import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { errorResponses, jsonContent, jsonResponse, sessionAuth } from '@server/core/openapi';
import { eventParamsSchema } from '@vyte/contracts/events';
import {
  createGuestGroupSchema,
  groupAnswerResponseSchema,
  groupAnswerSchema,
  groupInvitationImageParamsSchema,
  groupInvitationParamsSchema,
  groupInvitationResponseSchema,
  guestGroupParamsSchema,
  guestGroupResponseSchema,
  guestGroupsResponseSchema,
  updateGuestGroupSchema,
} from '@vyte/contracts/guest-groups';
import { EVENT_GUEST_GROUPS_MAX, EVENT_GUESTS_MAX } from '@vyte/contracts/guests-limits';

export function registerGuestGroupsDocs(registry: OpenAPIRegistry) {
  const base = { tags: ['Guest groups'], security: sessionAuth };
  const write = 'Owner and editors. A past event is read-only and answers 409.';

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/events/{id}/guest-groups',
    summary: 'List the guest groups',
    description:
      'Members only, also for a past event. Oldest first, with the token of each shared link ' +
      '(`null` while it is off). Sent with `Cache-Control: no-store`.',
    request: { params: eventParamsSchema },
    responses: {
      200: jsonResponse('The groups of the event', guestGroupsResponseSchema),
      ...errorResponses(400, 401, 404),
    },
  });

  registry.registerPath({
    ...base,
    method: 'post',
    path: '/events/{id}/guest-groups',
    summary: 'Create a guest group',
    description:
      `${write} The group gets its link at once. \`startTime\` is a local time on the first day ` +
      "of the event, in the event's time zone, before its end; without one the group starts " +
      'with the event. `maxGuests` closes the link once the group has that many guests, also ' +
      `counting those the hosts added. At most ${EVENT_GUEST_GROUPS_MAX} groups per event (409 beyond).`,
    request: { params: eventParamsSchema, body: jsonContent(createGuestGroupSchema) },
    responses: {
      201: jsonResponse('The new group with its link', guestGroupResponseSchema),
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...base,
    method: 'patch',
    path: '/events/{id}/guest-groups/{groupId}',
    summary: 'Change a guest group',
    description:
      `${write} A new allowance counts for the next answers only. A new start time reaches ` +
      'every guest of the group.',
    request: { params: guestGroupParamsSchema, body: jsonContent(updateGuestGroupSchema) },
    responses: {
      200: jsonResponse('The updated group', guestGroupResponseSchema),
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...base,
    method: 'delete',
    path: '/events/{id}/guest-groups/{groupId}',
    summary: 'Delete a guest group',
    description: `${write} Its link stops working. Its guests and their answers stay, without a group.`,
    request: { params: guestGroupParamsSchema },
    responses: {
      204: { description: 'Group deleted' },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...base,
    method: 'post',
    path: '/events/{id}/guest-groups/{groupId}/token',
    summary: 'Renew the link of a guest group',
    description: `${write} The old link answers 404 from now on. Also turns a link on again.`,
    request: { params: guestGroupParamsSchema },
    responses: {
      200: jsonResponse('The group with the new link', guestGroupResponseSchema),
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    ...base,
    method: 'delete',
    path: '/events/{id}/guest-groups/{groupId}/token',
    summary: 'Turn the link of a guest group off',
    description:
      'Owner and editors, also for a past event. The link answers 404; the personal links of ' +
      'its guests keep working.',
    request: { params: guestGroupParamsSchema },
    responses: {
      200: jsonResponse('The group without a link', guestGroupResponseSchema),
      ...errorResponses(400, 401, 403, 404),
    },
  });

  registerGroupInvitationsDocs(registry);
}

function registerGroupInvitationsDocs(registry: OpenAPIRegistry) {
  const base = { tags: ['Group invitations'] };
  const notFoundNote =
    'An unknown, malformed, renewed, disabled or deleted link answers 404, all with the same body.';

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/group-invitations/{token}',
    summary: 'Read the invitation of a group',
    description:
      'Public, through the shared link of a group. The event with the start time of the group, ' +
      'the allowance, whether answers are open and whether it is full; never the name of the group or its guests. ' +
      `Once the event is over only its title. ${notFoundNote}`,
    request: { params: groupInvitationParamsSchema },
    responses: {
      200: jsonResponse('The invitation', groupInvitationResponseSchema),
      ...errorResponses(404),
    },
  });

  registry.registerPath({
    ...base,
    method: 'post',
    path: '/group-invitations/{token}',
    summary: 'Answer through the link of a group',
    description:
      'Creates a guest with this name and answer and returns the token of their personal link ' +
      '(`/rsvp/{token}`), which can change the answer later. Every request creates a new guest. ' +
      `409 once answers are closed, the group is full or the event has ${EVENT_GUESTS_MAX} guests ` +
      `(fewer for a demo event). Rate limited per client IP. ${notFoundNote}`,
    request: { params: groupInvitationParamsSchema, body: jsonContent(groupAnswerSchema) },
    responses: {
      201: jsonResponse('The personal link of the new guest', groupAnswerResponseSchema),
      ...errorResponses(400, 403, 404, 409, 429),
    },
  });

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/group-invitations/{token}/calendar',
    summary: 'Calendar file of a group invitation',
    description:
      'An `.ics` file with place name and address and the start time of the group. 404 once the ' +
      `event is over. ${notFoundNote}`,
    request: { params: groupInvitationParamsSchema },
    responses: {
      200: {
        description: 'The calendar file',
        content: { 'text/calendar': { schema: { type: 'string', format: 'binary' } } },
      },
      ...errorResponses(404),
    },
  });

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/group-invitations/{token}/images/{imageId}',
    summary: 'Get an image of the event',
    description: `So the page of the group needs no session. 404 once the event is over. ${notFoundNote}`,
    request: { params: groupInvitationImageParamsSchema },
    responses: {
      200: {
        description: 'The image',
        content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } },
      },
      ...errorResponses(404),
    },
  });

  registry.registerPath({
    ...base,
    method: 'get',
    path: '/group-invitations/{token}/preview',
    summary: 'Preview image of a shared group invitation',
    description: `The cover cut to 1200 × 630 as JPEG, for \`og:image\`. 404 without an image and once the event is over. Rate limited per client IP. ${notFoundNote}`,
    request: { params: groupInvitationParamsSchema },
    responses: {
      200: {
        description: 'The image',
        content: { 'image/jpeg': { schema: { type: 'string', format: 'binary' } } },
      },
      ...errorResponses(404, 429),
    },
  });
}
