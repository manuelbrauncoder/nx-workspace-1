import sharp from 'sharp';
import { expect, test } from './fixtures';
import { gotoHydrated } from './support/hydration';

const HOUR = 60 * 60 * 1000;

/** A real JPEG, small enough to upload fast; the API decodes every file it gets. */
function photo(): Promise<Buffer> {
  return sharp({ create: { width: 640, height: 480, channels: 3, background: '#d8845a' } })
    .jpeg()
    .toBuffer();
}

// The photo link of a guest (the QR code on the place card): /photos/:token. Uploads are open
// from the start of the event.
test.describe('Photo link', () => {
  test('a guest uploads a photo during the event', async ({ page, host }) => {
    const now = Date.now();
    const event = await host.createEvent({
      startsAt: new Date(now - HOUR).toISOString(),
      endsAt: new Date(now + 4 * HOUR).toISOString(),
    });
    const guest = await host.addGuest(event.id, { name: 'Mia Gast' });

    await gotoHydrated(page, `/photos/${guest.photoToken}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Hey Mia Gast, teil deine Fotos' }),
    ).toBeVisible();
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'party.jpg', mimeType: 'image/jpeg', buffer: await photo() });

    await expect(page.getByText('Hochgeladen: 1 von 1.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Foto 1 löschen' })).toBeVisible();
  });
});
