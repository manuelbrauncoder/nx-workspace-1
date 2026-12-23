import { expect, test } from './fixtures';
import { choose } from './support/answer';
import { gotoHydrated } from './support/hydration';

// The shared link of a guest group: /join/:token, no sign-in and no name on the list before.
test.describe('Group link', () => {
  test(
    'a guest answers through the group link and changes the answer on their personal page',
    { tag: '@critical' },
    async ({ page, host }) => {
      const event = await host.createEvent();
      const group = await host.createGroup(event.id, { name: 'Geheime Runde', maxCompanions: 2 });

      await gotoHydrated(page, `/join/${group.token}`);
      await expect(page.getByRole('heading', { level: 1, name: event.title })).toBeVisible();
      await expect(page.getByText(group.name)).toHaveCount(0);

      await page.getByRole('textbox', { name: 'Dein Name' }).fill('Nora Gast');
      await choose(page, 'Bin dabei');
      await page.getByRole('button', { name: 'Ein Kind mehr' }).click();
      // A double click must not create two guests.
      await page.getByRole('button', { name: 'Antwort senden' }).dblclick();

      const thanks = page.getByRole('heading', { level: 1, name: 'Danke, Nora Gast!' });
      await expect(thanks).toBeVisible();
      await expect(thanks).toBeFocused();
      const guests = await host.guests(event.id);
      expect(guests).toHaveLength(1);
      expect(guests[0]).toMatchObject({
        name: 'Nora Gast',
        groupId: group.id,
        response: 'accepted',
        companions: 1,
        childCompanions: 1,
        answeredBy: 'guest',
      });
      await expect(page).toHaveURL(`/rsvp/${guests[0]!.token}`);

      await page.getByRole('button', { name: 'Antwort ändern' }).click();
      await choose(page, 'Klappt nicht');
      await page.getByRole('button', { name: 'Antwort senden' }).click();

      await expect(page.getByText('Schade, vielleicht beim nächsten Mal.')).toBeVisible();
      const changed = await host.guests(event.id);
      expect(changed).toHaveLength(1);
      expect(changed[0]).toMatchObject({ response: 'declined', companions: 0 });
    },
  );

  test('a group at its limit says so instead of showing the form', async ({ page, host }) => {
    const event = await host.createEvent();
    const group = await host.createGroup(event.id, { name: 'Familie', maxGuests: 1 });
    await gotoHydrated(page, `/join/${group.token}`);
    // Somebody else takes the only place while the page is open.
    await host.addGuest(event.id, { name: 'Erster Gast', groupId: group.id });

    await page.getByRole('textbox', { name: 'Dein Name' }).fill('Zweiter Gast');
    await choose(page, 'Bin dabei');
    await page.getByRole('button', { name: 'Antwort senden' }).click();

    await expect(
      page.getByRole('heading', { name: 'Es sind keine Plätze mehr frei' }),
    ).toBeFocused();
    await expect(page.getByRole('button', { name: 'Antwort senden' })).toHaveCount(0);
    expect(await host.guests(event.id)).toHaveLength(1);
  });

  test('an unknown group link answers 404 and says so', async ({ page }) => {
    const response = await page.goto(`/join/${'x'.repeat(43)}`);

    expect(response?.status()).toBe(404);
    expect(response?.headers()['referrer-policy']).toBe('no-referrer');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Einladung nicht gefunden' }),
    ).toBeVisible();
  });
});
