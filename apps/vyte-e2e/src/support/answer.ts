import { expect, type Page } from '@playwright/test';

/** Picks an answer the way a guest does: a tap on the card. The radio itself sits hidden below. */
export async function choose(page: Page, answer: 'Bin dabei' | 'Klappt nicht'): Promise<void> {
  await page.getByText(answer, { exact: true }).click();
  await expect(page.getByRole('radio', { name: answer })).toBeChecked();
}
