import { expect, test } from '@playwright/test';

test('G starts the showcase lap, a card appears, and ArrowUp ends it with the car still moving', async ({
  page,
}) => {
  test.slow();
  await page.goto('/?perf&quality=off#/drive');
  const perf = page.locator('output.perf');
  await expect(perf).toHaveAttribute('data-frames', /[1-9]/);
  const button = page.getByRole('button', { name: 'Showcase Lap' });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('g');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Showcase lap' })).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.down('ArrowUp');
  await expect(button).toHaveAttribute('aria-pressed', 'false', { timeout: 15_000 });
  await expect.poll(async () => Number(await perf.getAttribute('data-speed'))).toBeGreaterThan(3);
  await page.keyboard.up('ArrowUp');
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('there is no Showcase Lap button', async ({ page }) => {
    await page.goto('/?perf#/drive');
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await expect(page.getByRole('button', { name: 'Home' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Showcase Lap' })).toHaveCount(0);
  });
});
