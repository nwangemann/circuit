import { expect, test } from '@playwright/test';

// `?perf` writes the car's place onto the overlay twice a second. The simulation caps a frame at
// 0.1 s, so a slow software renderer simulates less than the wall clock: the checks wait for
// thresholds rather than timing exact positions.

test('the car starts in the garage, the keys drive it, and R puts it back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?perf&quality=off#/');
  const perf = page.locator('output.perf');
  await expect(perf).toHaveAttribute('data-z', /\d/);
  const read = async (name: 'x' | 'z' | 'speed') => Number(await perf.getAttribute(`data-${name}`));
  const start = { x: await read('x'), z: await read('z') };
  expect(await read('speed')).toBe(0);
  // It starts parked in the career box, inside the garage.
  expect(start.x).toBeGreaterThan(97);
  await expect(perf).toHaveAttribute('data-zone', '#/career');

  // Two seconds of ArrowUp: nose out of the garage, toward −X and the track.
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(2000);
  await expect.poll(() => read('x'), { timeout: 10_000 }).toBeLessThan(start.x - 12);
  await expect.poll(() => read('speed'), { timeout: 10_000 }).toBeGreaterThan(12);
  await page.keyboard.up('ArrowUp');

  // Left with throttle. Facing −X, the car's left is +Z.
  const before = await read('z');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => read('z'), { timeout: 10_000 }).toBeGreaterThan(before + 1);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowUp');
  // Steering keys do not leave the home route.
  await expect(page).toHaveURL(/#\/$/);

  await page.keyboard.press('KeyR');
  await expect.poll(() => read('z'), { timeout: 5_000 }).toBeCloseTo(start.z, 1);
  expect(await read('x')).toBeCloseTo(start.x, 1);
  await expect.poll(() => read('speed'), { timeout: 5_000 }).toBe(0);
  expect(errors).toEqual([]);
});
