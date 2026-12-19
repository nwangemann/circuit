import { expect, test } from '@playwright/test';

test('the other car laps the circuit: its place along the lap changes and nothing errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // An automated browser gets no AI cars; hiding `navigator.webdriver` puts them in.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
  });
  await page.goto('/?perf#/');
  const overlay = page.locator('output.perf');
  await expect(overlay).toHaveAttribute('data-frames', /^[1-9]\d*$/);
  // Skip the opening show: the other car is not there while it plays.
  await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })));
  const along = async () => Number(await overlay.getAttribute('data-other-along'));
  await expect.poll(along, { timeout: 15_000 }).toBeGreaterThanOrEqual(0);
  const first = await along();
  await page.waitForTimeout(3000);
  const second = await along();
  expect(second).toBeGreaterThanOrEqual(0);
  expect(second).not.toBe(first);
  expect(errors).toEqual([]);
});
