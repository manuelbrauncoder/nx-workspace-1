import { expect, test } from './fixtures';

// The public save-the-date link: /save-the-date/:token, anyone with the link, no names.
test.describe('Save the date link', () => {
  test(
    'shows the event with the note of the hosts',
    { tag: '@critical' },
    async ({ page, host }) => {
      const event = await host.createEvent();
      const token = await host.enableSaveTheDate(event.id, 'Die Einladung kommt im Mai.');

      const response = await page.goto(`/save-the-date/${token}`);

      expect(response?.status()).toBe(200);
      await expect(page.getByText('Save the Date', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: event.title })).toBeVisible();
      await expect(page.getByText('Die Einladung kommt im Mai.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Zum Kalender hinzufügen' })).toHaveAttribute(
        'href',
        new RegExp(`/save-the-date/${token}/calendar$`),
      );
    },
  );

  test('an unknown link answers 404', async ({ page }) => {
    const response = await page.goto(`/save-the-date/${'x'.repeat(43)}`);

    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Nicht gefunden' })).toBeVisible();
  });
});
