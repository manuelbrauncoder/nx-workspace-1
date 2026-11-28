import { logger } from '@server/core/logger';
import { removeExpiredDemoAccounts } from './demo.service.js';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Deletes expired demo accounts now and then every hour, so an account outlives its time by an
 * hour at most. Started from `index.ts`, not from `createApp()`, so tests run without the timer.
 * The timer does not keep the process alive on shutdown.
 */
export function scheduleDemoCleanup(intervalMs = HOUR_MS): void {
  const run = async () => {
    try {
      const removed = await removeExpiredDemoAccounts();
      if (removed > 0) logger.info(`Deleted ${removed} expired demo accounts`);
    } catch (error) {
      logger.error({ err: error }, 'Could not delete the expired demo accounts');
    }
  };

  void run();
  setInterval(() => void run(), intervalMs).unref();
}
