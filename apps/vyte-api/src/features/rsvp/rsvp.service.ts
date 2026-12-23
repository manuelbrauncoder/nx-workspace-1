import { db } from '@server/core/db/db';
import { conflict, notFound } from '@server/core/errors';
import type { RsvpInput } from '@vyte/contracts/guests';
import { eq } from 'drizzle-orm';
import type { EventRow } from '../events/events.service.js';
import { events } from '../events/events.table.js';
import { isPast } from '../events/events.time.js';
import { guestGroups } from '../guest-groups/guest-groups.table.js';
import { companionsOf, requireAllowed } from '../guests/guests.service.js';
import { guests } from '../guests/guests.table.js';
import {
  answersOpen,
  answersUntil,
  invitationCalendar,
  invitationEvent,
  invitationImageFile,
  invitationPreview,
} from './rsvp.invitation.js';

type GuestRow = typeof guests.$inferSelect;

/** Every unknown, renewed or removed link answers this same 404. */
const notInvited = () => notFound('Invitation not found');

/** The guest of the link with their event and the start time of their group. */
async function invitationOf(token: string, lock = false, executor: Pick<typeof db, 'select'> = db) {
  const query = executor
    .select({ guest: guests, event: events, startTime: guestGroups.startTime })
    .from(guests)
    .innerJoin(events, eq(events.id, guests.eventId))
    .leftJoin(guestGroups, eq(guestGroups.id, guests.groupId))
    .where(eq(guests.token, token));
  const [row] = lock ? await query.for('update', { of: guests }) : await query;
  if (!row) throw notInvited();
  return row;
}

async function toInvitation(guest: GuestRow, event: EventRow, startTime: string | null) {
  // after the event a link shows only the title (docs/vyte/spec.md section 4, guest page)
  if (isPast(event)) return { past: true as const, event: { title: event.title } };

  return {
    past: false as const,
    open: answersOpen(event),
    answersUntil: answersUntil(event),
    event: await invitationEvent(event, startTime),
    guest: {
      name: guest.name,
      maxCompanions: guest.maxCompanions,
      response: guest.response,
      companions: guest.companions,
      childCompanions: guest.childCompanions,
      message: guest.message,
      respondedAt: guest.respondedAt,
    },
  };
}

export async function getInvitation(token: string) {
  const { guest, event, startTime } = await invitationOf(token);
  return toInvitation(guest, event, startTime);
}

/** The guest's own answer, with their row locked, so two answers at once end as one of them. */
export async function answer(token: string, input: RsvpInput) {
  const { guest, event, startTime } = await db.transaction(async (tx) => {
    const row = await invitationOf(token, true, tx);
    if (!answersOpen(row.event)) throw conflict('Answers are closed');

    const { companions, childCompanions } = companionsOf(input);
    requireAllowed(companions, row.guest.maxCompanions);

    const now = new Date();
    const [updated] = await tx
      .update(guests)
      .set({
        response: input.response,
        companions,
        childCompanions,
        companionsReduced: false,
        message: input.message,
        answeredBy: 'guest',
        respondedAt: now,
        updatedAt: now,
      })
      .where(eq(guests.id, row.guest.id))
      .returning();
    return { ...row, guest: updated! };
  });
  return toInvitation(guest, event, startTime);
}

export async function getImageFile(token: string, imageId: string) {
  const { event } = await invitationOf(token);
  return invitationImageFile(event, imageId);
}

export async function getPreviewImage(token: string) {
  const { event } = await invitationOf(token);
  return invitationPreview(event);
}

/** The calendar file of the invitation; 404 once the event is over. */
export async function getCalendar(token: string) {
  const { event, startTime } = await invitationOf(token);
  if (isPast(event)) throw notInvited();
  return invitationCalendar(event, startTime);
}
