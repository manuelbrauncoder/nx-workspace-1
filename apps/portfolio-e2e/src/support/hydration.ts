import type { Page, Response } from '@playwright/test';

/**
 * Opens a server-rendered page and waits until Angular has hydrated it. Before that the page
 * looks finished but ignores clicks and input. Angular removes the `ngh` markers of the server
 * render while it hydrates, so none left means the page is live.
 */
export async function gotoHydrated(page: Page, url: string): Promise<Response | null> {
  const response = await page.goto(url);
  await page.waitForFunction(() => document.querySelectorAll('[ngh]').length === 0);
  return response;
}
