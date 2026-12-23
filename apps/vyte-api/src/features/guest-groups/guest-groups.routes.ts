import { currentUserId, requireAuth } from '@server/auth/auth.middleware';
import { createRateLimit } from '@server/core/middleware/rate-limit';
import { parse } from '@server/core/validate';
import { eventParamsSchema } from '@vyte/contracts/events';
import {
  createGuestGroupSchema,
  groupAnswerSchema,
  groupInvitationImageParamsSchema,
  groupInvitationParamsSchema,
  guestGroupParamsSchema,
  updateGuestGroupSchema,
} from '@vyte/contracts/guest-groups';
import { Router } from 'express';
import { config } from '../../config/index.js';
import { noStore } from '../../shared/no-store.js';
import { tokenParams } from '../../shared/token-params.js';
import {
  answerAsGroup,
  createGroup,
  deleteGroup,
  disableGroupToken,
  getGroupCalendar,
  getGroupImageFile,
  getGroupInvitation,
  getGroupPreviewImage,
  listGroups,
  renewGroupToken,
  updateGroup,
} from './guest-groups.service.js';

/** The groups of an event for its hosts, mounted at `/events/:id/guest-groups`. */
export const guestGroupsRouter = Router({ mergeParams: true });

guestGroupsRouter.use(requireAuth, noStore);

guestGroupsRouter.get('/', async (req, res) => {
  const { id } = parse(eventParamsSchema, req.params);
  res.json({ groups: await listGroups(currentUserId(req), id) });
});

guestGroupsRouter.post('/', async (req, res) => {
  const { id } = parse(eventParamsSchema, req.params);
  const input = parse(createGuestGroupSchema, req.body);
  res.status(201).json({ group: await createGroup(currentUserId(req), id, input) });
});

guestGroupsRouter.patch('/:groupId', async (req, res) => {
  const { id, groupId } = parse(guestGroupParamsSchema, req.params);
  const input = parse(updateGuestGroupSchema, req.body);
  res.json({ group: await updateGroup(currentUserId(req), id, groupId, input) });
});

guestGroupsRouter.delete('/:groupId', async (req, res) => {
  const { id, groupId } = parse(guestGroupParamsSchema, req.params);
  await deleteGroup(currentUserId(req), id, groupId);
  res.status(204).end();
});

guestGroupsRouter.post('/:groupId/token', async (req, res) => {
  const { id, groupId } = parse(guestGroupParamsSchema, req.params);
  res.json({ group: await renewGroupToken(currentUserId(req), id, groupId) });
});

guestGroupsRouter.delete('/:groupId/token', async (req, res) => {
  const { id, groupId } = parse(guestGroupParamsSchema, req.params);
  res.json({ group: await disableGroupToken(currentUserId(req), id, groupId) });
});

/**
 * The shared link of a group, public, mounted at `/group-invitations`. Reading has no rate limit,
 * like a personal link: the web app renders the page on the server.
 */
export const groupInvitationsRouter = Router();

const NOT_INVITED = 'Invitation not found';

const previewRateLimit = createRateLimit({
  windowMinutes: config.rateLimit.previewWindowMinutes,
  maxRequests: config.rateLimit.previewMaxRequests,
  message: 'Too many requests, please try again later',
});

const answerRateLimit = createRateLimit({
  windowMinutes: config.rateLimit.rsvpWindowMinutes,
  maxRequests: config.rateLimit.rsvpMaxRequests,
  message: 'Too many answers, please try again later',
});

groupInvitationsRouter.get('/:token', noStore, async (req, res) => {
  const { token } = tokenParams(groupInvitationParamsSchema, req, NOT_INVITED);
  res.json({ invitation: await getGroupInvitation(token) });
});

groupInvitationsRouter.post('/:token', noStore, answerRateLimit, async (req, res) => {
  const { token } = tokenParams(groupInvitationParamsSchema, req, NOT_INVITED);
  const input = parse(groupAnswerSchema, req.body);
  res.status(201).json({ guest: await answerAsGroup(token, input) });
});

groupInvitationsRouter.get('/:token/calendar', noStore, async (req, res) => {
  const { token } = tokenParams(groupInvitationParamsSchema, req, NOT_INVITED);
  const file = await getGroupCalendar(token);
  res.attachment('event.ics').type('text/calendar; charset=utf-8').send(file);
});

groupInvitationsRouter.get('/:token/images/:imageId', async (req, res) => {
  const { token, imageId } = tokenParams(groupInvitationImageParamsSchema, req, NOT_INVITED);
  const file = await getGroupImageFile(token, imageId);
  // revalidated on every use, so a renewed or disabled link takes effect at once
  res.sendFile(file, { headers: { 'Cache-Control': 'private, no-cache' } });
});

// The only limited read: messengers fetch it from their own IPs, never the server rendering.
groupInvitationsRouter.get('/:token/preview', previewRateLimit, async (req, res) => {
  const { token } = tokenParams(groupInvitationParamsSchema, req, NOT_INVITED);
  const image = await getGroupPreviewImage(token);
  res.type('image/jpeg').set('Cache-Control', 'private, no-cache').send(image);
});
