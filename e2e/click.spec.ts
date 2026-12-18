import { expect, test } from '@playwright/test';
import { CAREER } from '../src/content/resume.ts';
import { yearMarkSpots } from '../src/core/layout.ts';
import { poseAt } from '../src/core/track.ts';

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

test('a click on a year mark on the road opens its role', async ({ page }) => {
  // Held from straight above the middle of each mark, so the mark fills the centre of the view
  // on any renderer. Marks are in lap order: the first is the first role.
  const marks = yearMarkSpots(CAREER.map((stop) => stop.start.slice(0, 4)));
  for (const i of [0, CAREER.length - 1]) {
    const mark = marks[i]!;
    const at = poseAt(mark.from + mark.length / 2, { x: 0, z: 0, heading: 0 });
    const cam = [at.x, 30, at.z, at.x, 0, at.z].map((n) => n.toFixed(2)).join(',');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/?perf&quality=off&cam=${cam}#/drive`);
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await page.waitForTimeout(1000);
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[i]!.id}$`));
  }
});
