import { db } from '@server/core/db/db';
import { badRequest, conflict, notFound } from '@server/core/errors';
import type {
  CreateGuestGroupInput,
  GroupAnswerInput,
  UpdateGuestGroupInput,
} from '@vyte/contracts/guest-groups';
import { EVENT_GUEST_GROUPS_MAX } from '@vyte/contracts/guests-limits';
import { and, asc, count, eq } from 'drizzle-orm';
import { newToken } from '../../shared/token.js';
import { type EventRow, type Executor, membership } from '../events/events.service.js';
import { events } from '../events/events.table.js';
import { atLocalTime, eventEnd, isPast } from '../events/events.time.js';
import {
  companionsOf,
  editableEvent,
  requireAllowed,
  requireRoom,
  roomError,
} from '../guests/guests.service.js';
import { guests } from '../guests/guests.table.js';
import {
  answersOpen,
  answersUntil,
  invitationCalendar,
  invitationEvent,
  invitationImageFile,
  invitationPreview,
} from '../rsvp/rsvp.invitation.js';
import { guestGroups } from './guest-groups.table.js';

const groupColumns = {
  id: guestGroups.id,
  name: guestGroups.name,
  maxCompanions: guestGroups.maxCompanions,
  startTime: guestGroups.startTime,
  maxGuests: guestGroups.maxGuests,
  token: guestGroups.token,
  createdAt: guestGroups.createdAt,
  updatedAt: guestGroups.updatedAt,
};

const ofEvent = (eventId: string, groupId: string) =>
  and(eq(guestGroups.id, groupId), eq(guestGroups.eventId, eventId));

const noGroup = () => notFound('Group not found');

/** The groups of the event, oldest first. Readable also once the event is over. */
export async function listGroups(userId: string, eventId: string) {
  await membership(userId, eventId);
  return db
    .select(groupColumns)
    .from(guestGroups)
    .where(eq(guestGroups.eventId, eventId))
    .orderBy(asc(guestGroups.createdAt), asc(guestGroups.id));
}

/** A group may start before or after the event, but not once it is over. All-day has no times. */
function requireStartBeforeEnd(event: EventRow, startTime: string | null | undefined) {
  if (!startTime || event.allDay) return;
  if (atLocalTime(event.startsAt, startTime, event.timeZone) >= eventEnd(event)) {
    throw badRequest('Validation failed', [
      { path: 'startTime', message: 'The start is not before the end of the event' },
    ]);
  }
}

/** A new group with its link. */
export function createGroup(userId: string, eventId: string, input: CreateGuestGroupInput) {
  return db.transaction(async (tx) => {
    const event = await editableEvent(tx, userId, eventId);
    requireStartBeforeEnd(event, input.startTime);
    const [existing] = await tx
      .select({ value: count() })
      .from(guestGroups)
      .where(eq(guestGroups.eventId, eventId));
    if ((existing?.value ?? 0) >= EVENT_GUEST_GROUPS_MAX) {
      throw conflict(`An event can have at most ${EVENT_GUEST_GROUPS_MAX} groups`);
    }
    const [group] = await tx
      .insert(guestGroups)
      .values({ ...input, eventId, token: newToken() })
      .returning(groupColumns);
    return group!;
  });
}

async function setGroup(
  tx: Executor,
  eventId: string,
  groupId: string,
  values: Partial<typeof guestGroups.$inferInsert>,
) {
  const [group] = await tx
    .update(guestGroups)
    .set({ ...values, updatedAt: new Date() })
    .where(ofEvent(eventId, groupId))
    .returning(groupColumns);
  if (!group) throw noGroup();
  return group;
}

/** A new allowance counts for the next answers; guests who answered keep theirs. */
export function updateGroup(
  userId: string,
  eventId: string,
  groupId: string,
  input: UpdateGuestGroupInput,
) {
  return db.transaction(async (tx) => {
    const event = await editableEvent(tx, userId, eventId);
    requireStartBeforeEnd(event, input.startTime);
    return setGroup(tx, eventId, groupId, input);
  });
}

/** Deletes the group and its link. Its guests and their answers stay, without a group. */
export function deleteGroup(userId: string, eventId: string, groupId: string) {
  return db.transaction(async (tx) => {
    await editableEvent(tx, userId, eventId);
    const deleted = await tx
      .delete(guestGroups)
      .where(ofEvent(eventId, groupId))
      .returning({ id: guestGroups.id });
    if (deleted.length === 0) throw noGroup();
  });
}

/** A new link; the old one answers 404 from now on. Also turns a link on again. */
export function renewGroupToken(userId: string, eventId: string, groupId: string) {
  return db.transaction(async (tx) => {
    await editableEvent(tx, userId, eventId);
    return setGroup(tx, eventId, groupId, { token: newToken() });
  });
}

/**
 * Turns the link off, also after the event, so nobody else can use a link that went too far. Guests
 * who answered through it keep their personal links.
 */
export function disableGroupToken(userId: string, eventId: string, groupId: string) {
  return db.transaction(async (tx) => {
    await membership(userId, eventId, tx, true);
    return setGroup(tx, eventId, groupId, { token: null });
  });
}

/** Every unknown, renewed, disabled or deleted link answers this same 404. */
async function groupOfLink(token: string, executor: Pick<typeof db, 'select'> = db) {
  const [row] = await executor
    .select({ group: guestGroups, event: events })
    .from(guestGroups)
    .innerJoin(events, eq(events.id, guestGroups.eventId))
    .where(eq(guestGroups.token, token));
  if (!row) throw notFound('Invitation not found');
  return row;
}

/** Counts every guest of the group, also those the hosts added. */
async function isGroupFull(
  executor: Pick<typeof db, 'select'>,
  group: { id: string; maxGuests: number | null },
) {
  if (group.maxGuests === null) return false;
  const [existing] = await executor
    .select({ value: count() })
    .from(guests)
    .where(eq(guests.groupId, group.id));
  return (existing?.value ?? 0) >= group.maxGuests;
}

/** What anyone with the link sees: never the name of the group or its guests. */
export async function getGroupInvitation(token: string) {
  const { group, event } = await groupOfLink(token);
  if (isPast(event)) return { past: true as const, event: { title: event.title } };

  return {
    past: false as const,
    open: answersOpen(event),
    answersUntil: answersUntil(event),
    full: (await isGroupFull(db, group)) || (await roomError(db, event.id, 1)) !== null,
    maxCompanions: group.maxCompanions,
    event: await invitationEvent(event, group.startTime),
  };
}

/**
 * Creates a guest of the group with this answer and returns their personal link. Every answer is
 * a new guest: matching names would tell who is on the list.
 */
export function answerAsGroup(token: string, input: GroupAnswerInput) {
  return db.transaction(async (tx) => {
    // The event first, like every write of the hosts, so the limit counts a stable list. The link
    // is read again after it: a host may have renewed it or closed the answers in between.
    const { event } = await groupOfLink(token, tx);
    await tx.select({ id: events.id }).from(events).where(eq(events.id, event.id)).for('update');
    const locked = await groupOfLink(token, tx);
    if (!answersOpen(locked.event)) throw conflict('Answers are closed');

    const { maxCompanions, id: groupId } = locked.group;
    const { companions, childCompanions } = companionsOf(input);
    requireAllowed(companions, maxCompanions);
    if (await isGroupFull(tx, locked.group)) throw conflict('The group is full');
    await requireRoom(tx, event.id, 1);

    const [guest] = await tx
      .insert(guests)
      .values({
        eventId: event.id,
        groupId,
        name: input.name,
        maxCompanions,
        token: newToken(),
        photoToken: newToken(),
        response: input.response,
        companions,
        childCompanions,
        message: input.message,
        answeredBy: 'guest',
        respondedAt: new Date(),
      })
      .returning({ token: guests.token });
    return guest!;
  });
}

export async function getGroupImageFile(token: string, imageId: string) {
  const { event } = await groupOfLink(token);
  return invitationImageFile(event, imageId);
}

export async function getGroupPreviewImage(token: string) {
  const { event } = await groupOfLink(token);
  return invitationPreview(event);
}

/** The calendar file with the start time of the group; 404 once the event is over. */
export async function getGroupCalendar(token: string) {
  const { group, event } = await groupOfLink(token);
  if (isPast(event)) throw notFound('Invitation not found');
  return invitationCalendar(event, group.startTime);
}
