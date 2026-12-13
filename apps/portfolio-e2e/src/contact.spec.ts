import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { gotoHydrated } from './support/hydration';
import { contactMessages } from './support/portfolio-api';

// The contact form at the end of the start page. Mail is off in config/e2e.json of the API, the
// message is stored for the admin inbox either way.
test.describe('Contact form', () => {
  test('sends a message to the admin inbox', { tag: '@critical' }, async ({ page, request }) => {
    // Unique, so the test finds its own message among those of earlier runs.
    const message = `Hallo, ich hätte ein Projekt für dich. ${randomUUID()}`;
    await gotoHydrated(page, '/#contact');

    const form = page
      .locator('form')
      .filter({ has: page.getByRole('button', { name: 'Nachricht senden' }) });
    await form.getByRole('textbox', { name: 'Name' }).fill('Erika Muster');
    await form.getByRole('textbox', { name: 'E-Mail' }).fill('erika@mail.dev');
    await form.getByRole('textbox', { name: 'Nachricht' }).fill(message);
    // A click, then the state: Spartan's checkbox is a button and updates after the click event.
    await form.getByRole('checkbox').click();
    await expect(form.getByRole('checkbox')).toBeChecked();
    await form.getByRole('button', { name: 'Nachricht senden' }).click();

    // The toast, the live region repeats the text for screen readers.
    await expect(page.getByText('Danke für deine Nachricht.').first()).toBeVisible();
    const inbox = await contactMessages(request);
    expect(inbox.find((item) => item.message === message)).toMatchObject({
      name: 'Erika Muster',
      email: 'erika@mail.dev',
      read: false,
    });
  });

  test('an empty form shows what is missing and sends nothing', async ({ page }) => {
    await gotoHydrated(page, '/#contact');

    await page.getByRole('button', { name: 'Nachricht senden' }).click();

    await expect(page.getByText('Bitte gib deinen Namen ein.')).toBeVisible();
    await expect(page.getByText('Bitte gib deine E-Mail-Adresse ein.')).toBeVisible();
    await expect(page.getByText('Bitte schreib eine Nachricht.')).toBeVisible();
    await expect(page.getByText('Bitte stimme der Verarbeitung deiner Daten zu.')).toBeVisible();
  });
});
