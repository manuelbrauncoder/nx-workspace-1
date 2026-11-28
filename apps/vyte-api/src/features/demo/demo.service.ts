import { hashPassword, insertUser } from '@server/auth/auth.service';
import { deleteUserAccount } from '@server/auth/user-deletion';
import { db } from '@server/core/db/db';
import { conflict, forbidden, HttpError } from '@server/core/errors';
import { logger } from '@server/core/logger';
import { DEMO_EVENTS_MAX } from '@vyte/contracts/events-limits';
import { and, count, eq, lte, sql } from 'drizzle-orm';
import { randomBytes, randomUUID } from 'node:crypto';
import { config } from '../../config/index.js';
import { eventMembers } from '../events/events.table.js';
import { demoAccounts } from './demo.table.js';

type Executor = Pick<typeof db, 'select'>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every demo account counts until the cleanup removed it, also one whose time is up. */
async function countDemoAccounts(executor: Executor) {
  const [row] = await executor.select({ value: count() }).from(demoAccounts);
  return row?.value ?? 0;
}

const demoAccountsTaken = () => conflict('All demo accounts are taken, please try again later');

/**
 * Creates a demo account. Nobody knows its password, so it can only be used through the session
 * the caller starts for it. Refused with 409 while `demo.maxActive` accounts exist.
 */
export async function createDemoAccount() {
  // a cheap first check, so a full demo costs no hashing; the one under the lock decides
  if ((await countDemoAccounts(db)) >= config.demo.maxActive) throw demoAccountsTaken();

  // hashed before the transaction, it is slow; the account is never signed in with it
  const passwordHash = await hashPassword(randomBytes(32).toString('base64url'));
  const expiresAt = new Date(Date.now() + config.demo.days * DAY_MS);

  return db.transaction(async (tx) => {
    // one start at a time, so two parallel ones cannot both take the last place
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('demo_accounts'))`);
    if ((await countDemoAccounts(tx)) >= config.demo.maxActive) throw demoAccountsTaken();

    // `.invalid` is reserved (RFC 2606), so the address can never belong to someone
    const user = await insertUser(
      { email: `demo-${randomUUID()}@demo.invalid`, name: 'Demo', passwordHash },
      tx,
    );
    await tx.insert(demoAccounts).values({ userId: user.id, expiresAt });
    return { user, demo: { expiresAt: expiresAt.toISOString() } };
  });
}

/** The demo of the user, or `null` for a regular account. */
export async function getDemo(userId: string, executor: Executor = db) {
  const [row] = await executor
    .select({ expiresAt: demoAccounts.expiresAt })
    .from(demoAccounts)
    .where(eq(demoAccounts.userId, userId));
  return row ? { expiresAt: row.expiresAt.toISOString() } : null;
}

/**
 * Ends a demo for good when its user signs out: deletes the account with everything it created,
 * so its place, its guests' data and its public links do not wait for `expiresAt`. 403 for a
 * regular account.
 */
export async function endDemo(userId: string) {
  if (!(await getDemo(userId))) throw forbidden('Only a demo account can be ended');
  await deleteUserAccount(userId);
}

/**
 * Whether the event belongs to a demo account. A demo event has no other member than its owner,
 * so writes to it run under the limits of the demo (`demo.maxGuests`, `demo.maxPhotos`).
 */
export async function isDemoEvent(executor: Executor, eventId: string) {
  const [row] = await executor
    .select({ userId: demoAccounts.userId })
    .from(eventMembers)
    .innerJoin(demoAccounts, eq(demoAccounts.userId, eventMembers.userId))
    .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.role, 'owner')));
  return row !== undefined;
}

/** Refuses what only a regular account may do, e.g. inviting editors (they would get accounts). */
export async function requireRegularAccount(userId: string, executor: Executor = db) {
  if (await getDemo(userId, executor)) {
    throw forbidden('A demo account cannot do this');
  }
}

/**
 * Lets a demo account create `DEMO_EVENTS_MAX` events. Runs in the transaction that creates the
 * event and locks the demo row, so parallel requests cannot both pass. Says whether the user is a
 * demo account.
 */
export async function assertDemoCanCreateEvent(
  userId: string,
  tx: Pick<typeof db, 'select'>,
): Promise<boolean> {
  const [demo] = await tx
    .select({ userId: demoAccounts.userId })
    .from(demoAccounts)
    .where(eq(demoAccounts.userId, userId))
    .for('update');
  if (!demo) return false;

  const [owned] = await tx
    .select({ value: count() })
    .from(eventMembers)
    .where(and(eq(eventMembers.userId, userId), eq(eventMembers.role, 'owner')));
  if ((owned?.value ?? 0) >= DEMO_EVENTS_MAX) {
    throw conflict(`A demo account can create ${DEMO_EVENTS_MAX} event`);
  }
  return true;
}

/**
 * Deletes the demo accounts whose time is up, with their events, guests, photos and files, the
 * same way an admin deletes an account. Returns how many went.
 */
export async function removeExpiredDemoAccounts(now = new Date()): Promise<number> {
  const expired = await db
    .select({ userId: demoAccounts.userId })
    .from(demoAccounts)
    .where(lte(demoAccounts.expiresAt, now));

  let removed = 0;
  for (const { userId } of expired) {
    try {
      await deleteUserAccount(userId);
      removed++;
    } catch (error) {
      // gone in the meantime, e.g. deleted by an admin
      if (error instanceof HttpError && error.status === 404) continue;
      logger.error({ err: error }, 'Could not delete an expired demo account');
    }
  }
  return removed;
}
