import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { gotoHydrated } from './support/hydration';
import { HOST_NAME } from './support/vyte-api';

/** Picks an answer the way a guest does: a tap on the card. The radio itself sits hidden below. */
async function choose(page: Page, answer: 'Bin dabei' | 'Klappt nicht'): Promise<void> {
  await page.getByText(answer, { exact: true }).click();
  await expect(page.getByRole('radio', { name: answer })).toBeChecked();
}

// The personal link of a guest: /rsvp/:token, no sign-in.
test.describe('RSVP link', () => {
  test(
    'a guest accepts with an adult, a child and a message',
    { tag: '@critical' },
    async ({ page, host }) => {
      const event = await host.createEvent();
      const guest = await host.addGuest(event.id, { name: 'Max Gast', maxCompanions: 2 });

      await gotoHydrated(page, `/rsvp/${guest.token}`);
      await expect(page.getByText('Hey Max Gast!')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: event.title })).toBeVisible();
      await expect(page.getByText(`${HOST_NAME} will mit dir feiern.`)).toBeVisible();

      await choose(page, 'Bin dabei');
      await page.getByRole('button', { name: 'Eine erwachsene Person mehr' }).click();
      await page.getByRole('button', { name: 'Ein Kind mehr' }).click();
      await page.getByRole('textbox', { name: /^Nachricht an/ }).fill('Ich bringe Kuchen mit.');
      await page.getByRole('button', { name: 'Antwort senden' }).click();

      await expect(page.getByRole('heading', { level: 1, name: 'Danke, Max Gast!' })).toBeVisible();
      await expect(page.getByText('Du bringst 1 Erwachsenen und 1 Kind mit.')).toBeVisible();
      expect(await host.guest(event.id, guest.id)).toMatchObject({
        response: 'accepted',
        companions: 2,
        childCompanions: 1,
        message: 'Ich bringe Kuchen mit.',
        answeredBy: 'guest',
      });
    },
  );

  test('a guest declines', { tag: '@critical' }, async ({ page, host }) => {
    const event = await host.createEvent();
    const guest = await host.addGuest(event.id, { name: 'Lena Gast' });

    await gotoHydrated(page, `/rsvp/${guest.token}`);
    await choose(page, 'Klappt nicht');
    await page.getByRole('button', { name: 'Antwort senden' }).click();

    await expect(page.getByText('Schade, vielleicht beim nächsten Mal.')).toBeVisible();
    expect(await host.guest(event.id, guest.id)).toMatchObject({
      response: 'declined',
      companions: 0,
    });
  });

  test('a renewed link answers 404 and says so', { tag: '@critical' }, async ({ page, host }) => {
    const event = await host.createEvent();
    const guest = await host.addGuest(event.id, { name: 'Tom Gast' });
    await host.renewGuestToken(event.id, guest.id);

    const response = await page.goto(`/rsvp/${guest.token}`);

    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Einladung nicht gefunden' }),
    ).toBeVisible();
  });

  test('a guest changes the answer later', async ({ page, host }) => {
    const event = await host.createEvent();
    const guest = await host.addGuest(event.id, { name: 'Jana Gast', maxCompanions: 1 });

    await gotoHydrated(page, `/rsvp/${guest.token}`);
    await choose(page, 'Bin dabei');
    await page.getByRole('button', { name: 'Antwort senden' }).click();
    await expect(page.getByText('Du kommst allein.')).toBeVisible();

    // The link opened again later, e.g. from the chat.
    await gotoHydrated(page, `/rsvp/${guest.token}`);
    await page.getByRole('button', { name: 'Antwort ändern' }).click();
    await choose(page, 'Klappt nicht');
    await page.getByRole('button', { name: 'Antwort senden' }).click();

    await expect(page.getByText('Schade, vielleicht beim nächsten Mal.')).toBeVisible();
    expect(await host.guest(event.id, guest.id)).toMatchObject({ response: 'declined' });
  });

  test('the host sees the answer in the guest list', async ({ page, host }) => {
    const event = await host.createEvent();
    const guest = await host.addGuest(event.id, { name: 'Paul Gast' });
    await gotoHydrated(page, `/rsvp/${guest.token}`);
    await choose(page, 'Bin dabei');
    await page.getByRole('button', { name: 'Antwort senden' }).click();
    await expect(page.getByText('Du kommst allein.')).toBeVisible();

    await gotoHydrated(
      page,
      `/sign-in?returnUrl=${encodeURIComponent(`/events/${event.id}/guests`)}`,
    );
    await page.getByRole('textbox', { name: 'E-Mail' }).fill(host.email);
    await page.getByRole('textbox', { name: 'Passwort' }).fill(host.password);
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();

    await expect(page).toHaveURL(`/events/${event.id}/guests`);
    const row = page.getByRole('listitem').filter({ hasText: 'Paul Gast' });
    await expect(row.getByText('Kommt')).toBeVisible();
  });
});
