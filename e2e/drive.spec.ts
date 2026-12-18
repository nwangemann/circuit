import { expect, test } from '@playwright/test';
import { CAREER } from '../src/content/resume.ts';
import { BOOST_STRIPS, JUMP_RAMPS } from '../src/core/layout.ts';
import { poseAt } from '../src/core/track.ts';

/** Parking in the garage opens Career at the current role. */
const CURRENT = `#/career/${CAREER.at(-1)!.id}`;

// `?perf` writes the car's place onto the overlay twice a second. The simulation caps a frame at
// 0.1 s, so a slow software renderer simulates less than the wall clock: the checks wait for
// thresholds rather than timing exact positions.

test('the car starts in the garage, the keys drive it, and R puts it back', async ({ page }) => {
  // A software renderer under parallel load simulates far less than the wall clock.
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?perf&quality=off#/drive');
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
  await expect.poll(() => read('x'), { timeout: 40_000 }).toBeLessThan(start.x - 12);
  await expect.poll(() => read('speed'), { timeout: 40_000 }).toBeGreaterThan(12);
  await page.keyboard.up('ArrowUp');

  // Left with throttle. Facing −X, the car's left is +Z.
  const before = await read('z');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => read('z'), { timeout: 40_000 }).toBeGreaterThan(before + 1);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowUp');
  // Steering keys do not leave Drive.
  await expect(page).toHaveURL(/#\/drive$/);

  await page.keyboard.press('KeyR');
  await expect.poll(() => read('z'), { timeout: 20_000 }).toBeCloseTo(start.z, 1);
  expect(await read('x')).toBeCloseTo(start.x, 1);
  await expect.poll(() => read('speed'), { timeout: 20_000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('driving away from a place and parking again do not add history', async ({ page }) => {
  // Driving by feedback on a software renderer is slow: three times the usual time limit.
  test.slow();
  // One entry before the site, so one press of Back must leave it.
  await page.goto('about:blank');
  await page.goto('/?perf&quality=off#/drive');
  const perf = page.locator('output.perf');
  await expect(perf).toHaveAttribute('data-z', /\d/);
  const read = async () => Number(await perf.getAttribute('data-x'));

  // The car starts in the career box with its zone disarmed: sitting there opens nothing.
  await expect(page.getByRole('button', { name: 'Open Career' })).toHaveCount(0);
  await expect(page).toHaveURL(/#\/drive$/);

  // Out of the garage and back in again, in reverse: the box is armed now, and stopping opens it.
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => read(), { timeout: 10_000 }).toBeLessThan(96);
  await page.keyboard.up('ArrowUp');
  // Brake and reverse in one hold until the car is back at the opening (x 97).
  await page.keyboard.down('ArrowDown');
  await expect.poll(() => read(), { timeout: 30_000 }).toBeGreaterThan(96.5);
  await page.keyboard.up('ArrowDown');
  // From here the car is brought to rest in the box's middle (x 102) in short taps, until it has
  // stopped there and the place has opened. The overlay reports only twice a second, too stale
  // to steer by on a slow runner, so each tap reads the live pose `?perf` exposes: while the car
  // is moving it brakes (the key against the motion), and once it is nearly still it creeps
  // toward the middle.
  const live = () =>
    page.evaluate(() => {
      const car = (globalThis as unknown as { circuitCar: { x: number; speed: number } })
        .circuitCar;
      return { x: car.x, speed: car.speed };
    });
  const trace: string[] = [];
  for (let i = 0; i < 120 && !page.url().endsWith(CURRENT); i++) {
    const { x, speed } = await live();
    trace.push(`${x.toFixed(2)}@${speed.toFixed(2)}`);
    // Reversing moves the car toward +x, out of the garage's opening and into the box.
    const key =
      speed < -0.4
        ? 'ArrowUp'
        : speed > 0.4
          ? 'ArrowDown'
          : x < 100.8
            ? 'ArrowDown'
            : x > 103.2
              ? 'ArrowUp'
              : null;
    if (key) {
      await page.keyboard.down(key);
      await page.waitForTimeout(Math.abs(speed) > 0.4 ? 120 : 150);
      await page.keyboard.up(key);
    }
    await page.waitForTimeout(250);
  }
  await expect(page, `x@speed per nudge: ${trace.join(' ')}`).toHaveURL(new RegExp(`${CURRENT}$`), {
    timeout: 5_000,
  });

  // Holding the throttle drives away, into Drive.
  await page.keyboard.down('ArrowUp');
  await expect(page).toHaveURL(/#\/drive$/, { timeout: 10_000 });
  await page.keyboard.up('ArrowUp');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('under reduced motion the lap still draws, with the ramp and the boost strip in view', async ({
  page,
}) => {
  // The ramp is flat paint and nothing along the lap animates; the page keeps drawing and says
  // nothing in the console. Held over each in turn, so both are in the frame.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  const frames = async () => Number(await page.locator('output.perf').getAttribute('data-frames'));
  for (const along of [
    ...JUMP_RAMPS.map((ramp) => ramp.lip - 6),
    ...BOOST_STRIPS.map((strip) => strip.from + 10),
  ]) {
    const at = poseAt(along, { x: 0, z: 0, heading: 0 });
    const cam = [at.x, 25, at.z, at.x, 0, at.z].map((n) => n.toFixed(2)).join(',');
    await page.goto(`/?perf&quality=off&cam=${cam}#/drive`);
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    const before = await frames();
    await expect.poll(frames, { timeout: 20_000 }).toBeGreaterThan(before);
  }
  expect(problems).toEqual([]);
});
