import { logger } from './logger';

type ShutdownHook = () => Promise<void>;

const hooks: ShutdownHook[] = [];

/**
 * Registers work for the shutdown of `startServer()`, e.g. closing a connection. A module
 * registers itself, so the server only loads what an app uses (the Redis client only with the
 * cache).
 */
export function onShutdown(hook: ShutdownHook): void {
  hooks.push(hook);
}

/** Runs every hook, a failing one does not stop the others. */
export async function runShutdownHooks(): Promise<void> {
  const results = await Promise.allSettled(hooks.map((hook) => hook()));
  for (const result of results) {
    if (result.status === 'rejected') logger.error({ err: result.reason }, 'Shutdown hook failed');
  }
}
