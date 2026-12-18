import { expect, test, type Page } from '@playwright/test';
import { CAREER, PROFILE } from '../src/content/resume.ts';
import { signCubes, signLines } from '../src/core/glyphs.ts';
import { buildVolley, sparksFor } from '../src/core/fireworks.ts';
import { TIERS } from '../src/core/quality.ts';
import { contrastFailures } from './contrast.ts';

const CURRENT = CAREER.at(-1)!;
/** The current role's titles besides `PROFILE.title`, which the card gives once. */
const OTHER_TITLES = CURRENT.role.replace(`${PROFILE.title}, `, '');

// Reduced motion: the opening show does not play, so the card shows at once.
test.use({ reducedMotion: 'reduce' });

test('the site opens on the landing, adding nothing to history', async ({ page }) => {
  // One entry before the site, so one press of Back must leave it.
  await page.goto('about:blank');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Introduction' })).toBeVisible();
  await expect(page.locator('p[role=status]')).toHaveText(/^Start/);
  // The bare address is left as it is.
  expect(new URL(page.url()).hash).toBe('');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('the landing shows the title card, with the dock as its destinations', async ({ page }) => {
  await page.goto('/?perf');
  const card = page.getByRole('region', { name: 'Introduction' });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('Interactive resume');
  await expect(card).toContainText(PROFILE.name);
  await expect(card).toContainText(PROFILE.title);
  // The title is said once; the role's other titles are the link to it.
  await expect(card.getByText(PROFILE.title, { exact: true })).toHaveCount(1);
  const now = card.getByRole('link', { name: OTHER_TITLES });
  await expect(now).toHaveAttribute('href', `#/career/${CURRENT.id}`);
  await expect(now).toHaveText(`${OTHER_TITLES}, ${CURRENT.organisation}`);
  const dock = card.getByRole('navigation', { name: 'Sections' });
  await expect(dock.getByRole('link')).toHaveText([/Drive/, /Career/, /Projects/, /Contact/]);
  // One dock on the page, and the corner title gives way to the card.
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(1);
  await expect(page.locator('.title-block')).toHaveCount(0);
  expect(await contrastFailures(page)).toEqual([]);

  // Tab reaches the role line, then the four destinations, then the corner.
  await page.locator('body').focus();
  const order = [OTHER_TITLES, 'Drive', 'Career', 'Projects', 'Contact', 'Keys'];
  for (const name of order) {
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toContainText(name);
  }
});

test('each destination opens its route by click and by its key', async ({ page }) => {
  // Eight page loads, each drawn on the CPU.
  test.slow();
  const places: { key: string; name: RegExp; hash: RegExp }[] = [
    { key: '1', name: /Drive/, hash: /#\/drive$/ },
    { key: '2', name: /Career/, hash: new RegExp(`#/career/${CURRENT.id}$`) },
    { key: '3', name: /Projects/, hash: /#\/projects$/ },
    { key: '4', name: /Contact/, hash: /#\/contact$/ },
  ];
  for (const place of places) {
    await page.goto('/?perf');
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await page
      .getByRole('region', { name: 'Introduction' })
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: place.name })
      .click();
    await expect(page).toHaveURL(place.hash);
    await expect(page.getByRole('region', { name: 'Introduction' })).toHaveCount(0);

    await page.goto('about:blank');
    await page.goto('/?perf');
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await page.keyboard.press(place.key);
    await expect(page).toHaveURL(place.hash);
  }
});

test('a destination leaves the landing and the dock goes back to the foot', async ({ page }) => {
  await page.goto('/?perf');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  await page.keyboard.press('2');
  await expect(page).toHaveURL(new RegExp(`#/career/${CURRENT.id}$`));
  await expect(page.getByRole('region', { name: 'Introduction' })).toHaveCount(0);
  await expect(page.locator('nav.dock')).not.toHaveClass(/on-card/);
  // Escape climbs: the Career overview, Drive, then the landing again with its card.
  for (const hash of [/#\/career$/, /#\/drive$/, /#\/$/]) {
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(hash);
  }
  await expect(page.getByRole('region', { name: 'Introduction' })).toBeVisible();
});

test.describe('while the opening show plays', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('only the plain resume link shows in the corner', async ({ page }) => {
    await page.goto('/?show=2');
    await expect(page.locator('html')).toHaveAttribute('data-show-playing', '');
    await expect(page.getByRole('link', { name: 'Plain resume' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Keys/ })).toBeHidden();
  });

  test('a key or a wheel skips the show, and the card is there', async ({ page }) => {
    for (const skip of ['key', 'wheel'] as const) {
      await page.goto('/?perf');
      await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
      await expect(page.locator('html')).toHaveAttribute('data-show-playing', '');
      if (skip === 'key') await page.keyboard.press('Shift');
      else
        await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })));
      await expect(page.locator('html')).not.toHaveAttribute('data-show-playing', '');
      await expect(page.getByRole('region', { name: 'Introduction' })).toBeVisible();
    }
  });
});

/**
 * What the opening show's two `Points` meshes (the swarm and the volley) leave in a frame: the
 * points the page drew in its last frame. Counted by wrapping the context's `drawArrays` before
 * the page loads; nothing else in the landing draws points on the low tier, which is what these
 * tests run on, so the count is the show's own meshes while they are mounted and none after.
 */
const COUNT_POINTS = () => {
  const w = window as unknown as { pointsDrawn: number; pointsLast: number };
  w.pointsDrawn = 0;
  w.pointsLast = 0;
  const proto = WebGL2RenderingContext.prototype;
  const draw = proto.drawArrays;
  proto.drawArrays = function (mode: number, first: number, count: number) {
    if (mode === this.POINTS) w.pointsDrawn += count;
    draw.call(this, mode, first, count);
  };
  const tick = () => {
    w.pointsLast = w.pointsDrawn;
    w.pointsDrawn = 0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

/** Points drawn per frame, once frames are being drawn and the count has stopped changing. */
async function settledPoints(page: Page): Promise<number> {
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await page.evaluate(
          () => (window as never as { pointsLast: number }).pointsLast,
        );
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [500], timeout: 20_000 },
    )
    .toBe(true);
  return last;
}

/** The swarm's drones and the volley's sparks on the low tier: the show's two meshes. */
const SHOW_POINTS =
  signCubes(signLines(PROFILE.name)).length / 3 + buildVolley(sparksFor(TIERS.low.sparks)).points;

/** The landing's points with no show at all: reduced motion mounts none of it. */
async function resting(page: Page, address: string): Promise<number> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(address);
  return settledPoints(page);
}

test.describe('the show leaves nothing behind', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(COUNT_POINTS);
  });

  test('reduced motion mounts neither the swarm nor the volley', async ({ page }) => {
    const base = await resting(page, '/?perf');
    // Held in the middle of the volley, the show would draw both meshes; with reduced motion it
    // does not play, so it draws neither.
    expect(await resting(page, '/?perf&show=7.5')).toBe(base);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?perf&show=7.5');
    expect(await settledPoints(page)).toBe(base + SHOW_POINTS);
    await page.goto('/?perf&show=3');
    expect(await settledPoints(page)).toBe(base + SHOW_POINTS);
  });

  test('a deep link mounts neither the swarm nor the volley', async ({ page }) => {
    const career = await resting(page, '/?perf#/career');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?perf#/career');
    expect(await settledPoints(page)).toBe(career);
  });

  test('a skip during the swarm ends with the card in place and both meshes gone', async ({
    page,
  }) => {
    const base = await resting(page, '/?perf');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?perf');
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await expect(page.locator('html')).toHaveAttribute('data-show-playing', '');
    await page.keyboard.press('Shift');
    await expect(page.locator('html')).not.toHaveAttribute('data-show-playing', '');
    await expect(page.getByRole('region', { name: 'Introduction' })).toBeVisible();
    expect(await settledPoints(page)).toBe(base);
  });

  test('the card stays readable while the volley bursts behind it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?perf&show=6.8');
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await expect(page.getByRole('region', { name: 'Introduction' })).toBeVisible();
    expect(await contrastFailures(page)).toEqual([]);
  });
});

test.describe('the high tier', () => {
  test('starts the scene without console errors', async ({ page }) => {
    // The software renderer draws the high tier slowly; nothing here is about timing.
    test.slow();
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?perf&tier=high');
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/, {
      timeout: 60_000,
    });
    expect(errors).toEqual([]);
  });
});
