import { expect, test } from '@playwright/test';

test('a click on a building opens its place, and a drag across it does not', async ({ page }) => {
  // From the projects overview the six bays face the camera in a row across the left and
  // middle of a wide window, a little above half way down.
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?perf&quality=off#/projects');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  await page.waitForTimeout(2500);
  const box = (await page.locator('canvas').boundingBox())!;
  const at = (fx: number) => [box.x + box.width * fx, box.y + box.height * 0.43] as const;

  // A drag that starts on a bay changes nothing.
  await page.mouse.move(...at(0.15));
  await page.mouse.down();
  await page.mouse.move(...at(0.3), { steps: 5 });
  await page.mouse.up();
  await expect(page).toHaveURL(/#\/projects$/);

  // A click on a bay opens a project. One of these points is on a bay at any rounding.
  for (const fx of [0.15, 0.25, 0.35, 0.45, 0.55]) {
    await page.mouse.click(...at(fx));
    if (/#\/projects\/.+/.test(page.url())) break;
  }
  await expect(page).toHaveURL(/#\/projects\/.+/);
});
