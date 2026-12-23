import { expect, test } from './fixtures';
import { choose } from './support/answer';
import { gotoHydrated } from './support/hydration';

// The guest groups of a host: /events/:id/guests/groups and the group in the guest list.
test.describe('Guest groups', () => {
  test('a host creates a group, a guest answers through its link and stands in the list with it', async ({
    page,
    host,
    browser,
  }) => {
    const event = await host.createEvent();
    await host.addGuest(event.id, { name: 'Zoe Ohnegruppe' });

    await gotoHydrated(page, '/sign-in');
    await page.getByRole('textbox', { name: 'E-Mail' }).fill(host.email);
    await page.getByRole('textbox', { name: 'Passwort' }).fill(host.password);
    await page.getByRole('main').getByRole('button', { name: 'Anmelden' }).click();
    await expect(page).toHaveURL('/events');

    await gotoHydrated(page, `/events/${event.id}/guests`);
    await page.getByRole('link', { name: 'Gruppen', exact: true }).click();
    await page.getByRole('button', { name: 'Gruppe anlegen' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Familie');
    await dialog.getByRole('textbox', { name: 'Höchstens so viele Gäste' }).fill('5');
    await dialog.getByRole('button', { name: 'Anlegen' }).click();
    await expect(
      page.getByRole('button', { name: 'Link kopieren für die Gruppe Familie' }),
    ).toBeFocused();

    // The link as the host passes it on, opened by somebody without an account.
    await page.getByRole('button', { name: 'Aktionen für die Gruppe Familie' }).click();
    await page.getByRole('menuitem', { name: 'QR-Code zeigen' }).click();
    const text = await page.getByRole('dialog').innerText();
    const path = /\/join\/[\w-]+/.exec(text)?.[0];
    expect(path).toBeDefined();
    const visitor = await browser.newContext();
    const guestPage = await visitor.newPage();
    await gotoHydrated(guestPage, path!);
    await guestPage.getByRole('textbox', { name: 'Dein Name' }).fill('Nora Gast');
    await choose(guestPage, 'Bin dabei');
    await guestPage.getByRole('button', { name: 'Antwort senden' }).click();
    await expect(
      guestPage.getByRole('heading', { level: 1, name: 'Danke, Nora Gast!' }),
    ).toBeVisible();
    await visitor.close();

    await gotoHydrated(page, `/events/${event.id}/guests`);
    const nora = page.getByRole('listitem').filter({ hasText: 'Nora Gast' });
    await expect(nora).toContainText('Familie');
    await page.getByRole('searchbox', { name: 'Nach Name oder Gruppe suchen' }).fill('famil');
    await expect(nora).toBeVisible();
    await expect(page.getByText('Zoe Ohnegruppe')).toHaveCount(0);
  });
});
