import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { events } from '../events/events.table.js';

/** Groups of guests, with a start time of their own and a shared link to answer through. */
export const guestGroups = pgTable(
  'guest_groups',
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    // only for the hosts
    name: text().notNull(),
    // copied to a guest when they answer through the link
    maxCompanions: integer('max_companions').notNull().default(0),
    // local `HH:mm` on the first day of the event, so it moves with the event; null = its start
    startTime: text('start_time'),
    // guests in the group before the link closes; null = only the limit of the event
    maxGuests: integer('max_guests'),
    // the shared link; null while it is off, renewing replaces it
    token: text().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('guest_groups_event_id_idx').on(table.eventId)],
);
