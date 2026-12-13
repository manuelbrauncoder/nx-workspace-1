import { expect, type Page, test } from '@playwright/test';
import { gotoHydrated } from './support/hydration';

/**
 * On a phone the language sits in the drawer, on a desktop in the settings menu. The drawer is
 * closed again afterwards: while open it hides the page from assistive technology, and so from
 * getByRole. Its close button already speaks the new language.
 */
async function chooseLanguage(page: Page, isMobile: boolean, language: 'English'): Promise<void> {
  if (isMobile) {
    await page.getByRole('button', { name: 'Menü öffnen' }).click();
    await page.getByRole('button', { name: 'Sprache wählen' }).click();
    await page.getByRole('menuitemradio', { name: language }).click();
    await page.getByRole('button', { name: 'Close' }).click();
  } else {
    await page.getByRole('button', { name: 'Einstellungen' }).click();
    await page.getByRole('menuitemradio', { name: language }).click();
  }
}

// The start page: hero, about, projects, skills and the contact form, content from the API.
test.describe('Start page', () => {
  test('renders the content of the API on the server', { tag: '@critical' }, async ({ page }) => {
    const response = await page.goto('/');

    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const section of ['Über mich', 'Projekte', 'Skill Set', 'Lust auf einen Austausch?']) {
      await expect(page.getByRole('heading', { level: 2, name: section })).toBeAttached();
    }
    await expect(page.getByRole('heading', { level: 3 }).first()).toBeAttached();
    // A failed request would show the failure alert in place of a section. The empty live region
    // of the toaster is an alert as well.
    await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
  });

  test('switches to English', async ({ page, isMobile }) => {
    await gotoHydrated(page, '/');

    await chooseLanguage(page, isMobile, 'English');

    await expect(page.getByRole('heading', { level: 2, name: 'About me' })).toBeAttached();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('the imprint comes from the API', async ({ page }) => {
    const response = await page.goto('/imprint');

    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Angaben gemäß § 5 DDG' }),
    ).toBeVisible();
  });
});
