import { users } from '@server/auth/users.table';
import { db } from '@server/core/db/db';
import { notFound } from '@server/core/errors';
import { imagePath, previewImage } from '@server/core/images';
import { PREVIEW_IMAGE } from '@vyte/contracts/preview-image';
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';
import { calendarFile, fullLocation } from '../events/events.calendar.js';
import type { EventRow } from '../events/events.service.js';
import { eventImages, eventMembers } from '../events/events.table.js';
import { atLocalTime, isPast } from '../events/events.time.js';

// What a personal link and a group link show of the event. `startTime` is the one of the group.

/** Answers are open until the deadline, or until the start of the event without one. */
export function answersUntil(event: EventRow): Date {
  return event.rsvpDeadline ?? event.startsAt;
}

export function answersOpen(event: EventRow, now = new Date()): boolean {
  return !isPast(event, now) && now < answersUntil(event);
}

/**
 * Start and end as the guests of a group see them. The own time of a group only changes what is
 * shown: the deadline, the end of the event and the photo uploads follow the event. The end is
 * left out when the event was moved so that it is no longer after the group's start.
 */
function shownTimes(event: EventRow, startTime: string | null) {
  const { startsAt, endsAt } = event;
  if (!startTime || event.allDay) return { startsAt, endsAt };
  const groupStart = atLocalTime(startsAt, startTime, event.timeZone);
  return { startsAt: groupStart, endsAt: endsAt && endsAt > groupStart ? endsAt : null };
}

/** Names of owner and editors who set one, the owner first; never an email. */
async function hostNames(eventId: string) {
  const rows = await db
    .select({ name: users.name })
    .from(eventMembers)
    .innerJoin(users, eq(users.id, eventMembers.userId))
    .where(and(eq(eventMembers.eventId, eventId), isNotNull(users.name)))
    .orderBy(sql`${eventMembers.role} = 'owner' desc`, asc(eventMembers.joinedAt));
  return rows.map((row) => row.name!);
}

/** The event before it is over: no guest list, no notes, no emails. */
export async function invitationEvent(event: EventRow, startTime: string | null) {
  const [images, hosts] = await Promise.all([
    db
      .select({
        id: eventImages.id,
        width: eventImages.width,
        height: eventImages.height,
        position: eventImages.position,
      })
      .from(eventImages)
      .where(eq(eventImages.eventId, event.id))
      .orderBy(asc(eventImages.position)),
    hostNames(event.id),
  ]);

  return {
    title: event.title,
    description: event.description,
    locationName: event.locationName,
    address: event.address,
    allDay: event.allDay,
    ...shownTimes(event, startTime),
    timeZone: event.timeZone,
    rsvpDeadline: event.rsvpDeadline,
    images,
    hosts,
  };
}

/** The file of an image, so the page needs no session; gone once the event is over. */
export async function invitationImageFile(event: EventRow, imageId: string) {
  if (isPast(event)) throw notFound('Image not found');

  const [image] = await db
    .select({ filename: eventImages.filename })
    .from(eventImages)
    .where(and(eq(eventImages.id, imageId), eq(eventImages.eventId, event.id)));
  if (!image) throw notFound('Image not found');
  return imagePath(image.filename);
}

/**
 * The cover (the first image) as the JPEG preview of the link; 404 without one and once the event
 * is over.
 */
export async function invitationPreview(event: EventRow) {
  if (isPast(event)) throw notFound('Image not found');

  const [cover] = await db
    .select({ filename: eventImages.filename })
    .from(eventImages)
    .where(and(eq(eventImages.eventId, event.id), eq(eventImages.position, 0)));
  if (!cover) throw notFound('Image not found');
  return previewImage(cover.filename, PREVIEW_IMAGE);
}

/** The calendar file, with the full address. */
export function invitationCalendar(event: EventRow, startTime: string | null) {
  return calendarFile({
    ...event,
    ...shownTimes(event, startTime),
    location: fullLocation(event),
  });
}
