import { expect, test } from '@playwright/test';

// `?perf` writes the car's place onto the overlay twice a second. The simulation caps a frame at
// 0.1 s, so a slow software renderer simulates less than the wall clock: the checks wait for
// thresholds rather than timing exact positions.

test('the keys drive the car, and R puts it back on the grid', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?perf&quality=off#/');
  const perf = page.locator('output.perf');
  await expect(perf).toHaveAttribute('data-z', /\d/);
  const read = async (name: 'x' | 'z' | 'speed') => Number(await perf.getAttribute(`data-${name}`));
  const grid = { x: await read('x'), z: await read('z') };
  expect(await read('speed')).toBe(0);
  // The grid is in no place's box.
  await expect(perf).toHaveAttribute('data-zone', '');

  // Two seconds of ArrowUp: down the straight, toward −Z.
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(2000);
  await expect.poll(() => read('z'), { timeout: 10_000 }).toBeLessThan(grid.z - 20);
  await expect.poll(() => read('speed'), { timeout: 10_000 }).toBeGreaterThan(15);
  await page.keyboard.up('ArrowUp');

  // Left with throttle. Facing −Z, the car's left is −X.
  const before = await read('x');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => read('x'), { timeout: 10_000 }).toBeLessThan(before - 1);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowUp');
  // Steering keys do not leave the home route.
  await expect(page).toHaveURL(/#\/$/);

  await page.keyboard.press('KeyR');
  await expect.poll(() => read('z'), { timeout: 5_000 }).toBeCloseTo(grid.z, 1);
  expect(await read('x')).toBeCloseTo(grid.x, 1);
  await expect.poll(() => read('speed'), { timeout: 5_000 }).toBe(0);
  expect(errors).toEqual([]);
});
