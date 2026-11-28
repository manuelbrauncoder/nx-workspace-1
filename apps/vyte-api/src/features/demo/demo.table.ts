import { users } from '@server/auth/users.table';
import { index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Marks a user as a demo account. It has no password anyone knows and is deleted with
 * everything it created once `expiresAt` has passed.
 */
export const demoAccounts = pgTable(
  'demo_accounts',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('demo_accounts_expires_at_idx').on(table.expiresAt)],
);
