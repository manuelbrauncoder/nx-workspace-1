import { db } from '@server/core/db/db';
import { notFound } from '@server/core/errors';
import { eq } from 'drizzle-orm';
import { revokeSessions } from './auth.session';
import { users } from './users.table';

/** The transaction that deletes the user. */
export type UserDeletionExecutor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

/**
 * Runs inside the transaction that deletes the user, before the delete, e.g. to collect the files
 * of the user or to delete rows the cascade does not reach. What it returns runs after the
 * deletion is committed, e.g. to remove those files.
 */
export type UserDeletionHook = (
  userId: string,
  tx: UserDeletionExecutor,
) => Promise<(() => Promise<void>) | void>;

const hooks = new Set<UserDeletionHook>();

/**
 * Lets a feature clean up what the database cascade does not cover when a user is deleted
 * (`deleteUserAccount()`, by an admin or by the app). Registering the same function again has
 * no effect. Returns a function that removes the hook again.
 *
 * @example
 * onUserDeleted(async (userId) => {
 *   const filenames = await imageFilenamesOfUser(userId);
 *   return () => removeImages(filenames);
 * });
 */
export function onUserDeleted(hook: UserDeletionHook): () => void {
  hooks.add(hook);
  return () => hooks.delete(hook);
}

/** Runs the hooks inside the deleting transaction and returns what has to run after it. */
export async function prepareUserDeletion(
  userId: string,
  tx: UserDeletionExecutor,
): Promise<() => Promise<void>> {
  // one after another: they share the transaction
  const cleanups: Awaited<ReturnType<UserDeletionHook>>[] = [];
  for (const hook of hooks) cleanups.push(await hook(userId, tx));
  return async () => {
    for (const cleanup of cleanups) await cleanup?.();
  };
}

/**
 * Deletes a user with everything the features hang on them: signs them out, runs the hooks of
 * `onUserDeleted()` in the deleting transaction and what they return once it is committed.
 * Throws a 404 when the user does not exist. The admin deletes through it, and so does an app
 * that removes accounts on its own, e.g. expired demo accounts.
 */
export async function deleteUserAccount(userId: string): Promise<void> {
  // signed out first, so the user cannot create rows while the hooks of the features run
  await revokeSessions(userId);

  // the hooks run in the same transaction as the delete, so what they decide still holds when
  // the user is gone; rows of features go with the user (cascade), files are removed afterwards
  const cleanUp = await db.transaction(async (tx) => {
    // the user row first: a row of a feature that references the user and is not committed yet
    // (a request that got past the sign-out) commits before the hooks look, or fails on the
    // foreign key afterwards, instead of slipping past the hooks
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
    const cleanups = await prepareUserDeletion(userId, tx);
    const deleted = await tx.delete(users).where(eq(users.id, userId)).returning({ id: users.id });
    if (deleted.length === 0) throw notFound('User not found');
    await revokeSessions(userId, tx);
    return cleanups;
  });

  await cleanUp();
}
