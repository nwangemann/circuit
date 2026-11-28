import { expect, test } from '@playwright/test';

test('the page loads and shows the name as a heading', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Nathan Wangemann' })).toBeVisible();
  expect(errors).toEqual([]);
});
