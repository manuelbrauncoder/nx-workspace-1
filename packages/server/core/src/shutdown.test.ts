import { describe, expect, it, vi } from 'vitest';
import { logger } from './logger';
import { onShutdown, runShutdownHooks } from './shutdown';

describe('shutdown hooks', () => {
  it('runs every hook, also after one fails, and logs the failure', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const ran: string[] = [];
    onShutdown(async () => {
      ran.push('first');
    });
    onShutdown(() => Promise.reject(new Error('cannot close')));
    onShutdown(async () => {
      ran.push('last');
    });

    await runShutdownHooks();

    expect(ran).toEqual(['first', 'last']);
    expect(error).toHaveBeenCalledWith(expect.anything(), 'Shutdown hook failed');
    error.mockRestore();
  });
});
