/// <reference lib="dom" />
// `focused` reads the page's active element, so this file needs the DOM types.
import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';
import { CAREER, PROFILE } from '../src/content/resume.ts';
import { contrastFailures } from './contrast.ts';

// The Career overview lists the stops newest first; the laps themselves run with time.
const NEWEST = CAREER.toReversed();

// Accessibility: every route by keyboard alone, without driving, with a visible focus ring;
// reduced motion; and text over the scene held to WCAG AA contrast. Copied from trail and
// adapted to this world's controls.

async function ready(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('canvas')).toBeVisible();
  // The resume has left the page: what is tested from here is the scene's own interface.
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  await expect(page.locator('p[role=status]')).not.toHaveText('');
}

/** What has focus, in words, and whether a focus ring shows on it. */
function focused(page: Page) {
  return page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body) return { name: 'body', ring: true };
    const s = getComputedStyle(a);
    const ring = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
    return {
      name: (a.getAttribute('aria-label') ?? a.textContent ?? '').trim().slice(0, 40),
      ring,
    };
  });
}

test(
  'every route is reachable with the keys alone, without driving',
  { tag: '@critical' },
  async ({ page }) => {
    // Several pages or many moves, each drawn on the CPU.
    test.slow();
    await ready(page, '/#/drive');
    const status = page.locator('p[role=status]');
    const press = async (key: string, address: RegExp) => {
      await page.keyboard.press(key);
      await expect(page).toHaveURL(address);
    };

    // Career opens at the current role, the last lap; Previous goes back in time.
    const count = CAREER.length;
    await press('2', new RegExp(`#/career/${CAREER.at(-1)!.id}$`));
    await expect(status).toHaveText(new RegExp(`stop ${count} of ${count}$`));
    for (let i = count - 2; i >= 0; i--) {
      await press('ArrowLeft', new RegExp(`#/career/${CAREER[i]!.id}$`));
      await expect(status).toHaveText(new RegExp(`stop ${i + 1} of ${count}$`));
    }
    // The career starts at lap 1: another step back stays there.
    await press('ArrowLeft', new RegExp(`#/career/${CAREER[0]!.id}$`));
    await press('ArrowRight', new RegExp(`#/career/${CAREER[1]!.id}$`));
    await press('Escape', /#\/career$/);

    await press('3', /#\/projects$/);
    for (const project of PROJECTS) {
      await press('d', new RegExp(`#/projects/${project.name}$`));
      await expect(page.getByRole('complementary', { name: 'Project' })).toContainText(
        project.title,
      );
    }
    // The bays are a circle: one more step is the first again.
    await press('d', new RegExp(`#/projects/${PROJECTS[0]!.name}$`));
    await press('a', new RegExp(`#/projects/${PROJECTS.at(-1)!.name}$`));
    await press('Escape', /#\/projects$/);

    await press('4', /#\/contact$/);
    await expect(page.getByRole('complementary', { name: 'Contact' })).toBeVisible();
    await press('1', /#\/drive$/);
    // Escape in Drive goes up to the landing.
    await press('Escape', /#\/$/);
    await press('3', /#\/projects$/);
    await press('1', /#\/drive$/);

    // Landmarks: one main heading, a labeled scene, a language.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('img', { name: /3D view of a small race circuit/ })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // Enter on a focused link moves the scene: the whole tour needs no pointer.
    const dock = page.getByRole('navigation', { name: 'Sections' });
    await dock.getByRole('link', { name: 'Career' }).focus();
    await page.keyboard.press('Enter');
    // Career opens at the current role; the list of all seven is one level up.
    await expect(page).toHaveURL(new RegExp(`#/career/${CAREER.at(-1)!.id}$`));
    await expect(
      page.getByRole('complementary', { name: 'Career stop' }).getByRole('heading', { level: 2 }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/career$/);
    const list = page
      .getByRole('complementary', { name: 'Career', exact: true })
      .getByRole('listitem');
    await list.nth(3).getByRole('link').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#/career/${NEWEST[3]!.id}$`));
    const panel = page.getByRole('complementary', { name: 'Career stop' });
    await expect(panel.getByRole('heading', { level: 2 })).toBeFocused();
    await panel.getByRole('button', { name: 'Close' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/drive$/);
    await expect(dock.getByRole('link', { name: 'Drive' })).toBeFocused();
  },
);

test('Tab reaches every control, in a sensible order, and each shows its focus', async ({
  page,
}) => {
  // Several pages or many moves, each drawn on the CPU.
  test.slow();
  // The dock's four sections, then Home and Showcase Lap (motion is allowed here).
  const dock = ['Drive', 'Career', 'Projects', 'Contact', 'Home', 'Showcase Lap'];
  // At a place the corner's name and title come first: a link back to the landing.
  const name = PROFILE.name;
  const laps = CAREER.map((s, i) => `Lap ${i + 1}: ${s.role}, ${s.organization}`.slice(0, 40));
  for (const [path, expected] of [
    // Career open at the current role, the last lap: Next is off. The landing's own order is
    // in landing.spec.ts.
    [
      `/#/career/${CAREER.at(-1)!.id}`,
      [name, 'Sound', 'Keys', 'About', 'Plain resume', ...dock, ...laps, 'Previous', 'Close'],
    ],
    // Drive: the dock, then the mini-map's three places.
    [
      '/#/drive',
      ['Sound', 'Keys', 'About', 'Plain resume', ...dock, 'Career', 'Projects', 'Contact'],
    ],
    [
      '/#/career/hovrtek',
      [
        name,
        'Sound',
        'Keys',
        'About',
        'Plain resume',
        ...dock,
        ...laps,
        'Previous',
        'Next',
        'Close',
      ],
    ],
    ['/#/projects', [name, 'Sound', 'Keys', 'About', 'Plain resume', ...dock, PROJECTS[0]!.title]],
    [
      '/#/contact',
      [
        name,
        'Sound',
        'Keys',
        'About',
        'Plain resume',
        ...dock,
        'GitHub: github.com',
        'LinkedIn: linkedin.com',
        'Close',
      ],
    ],
  ] as const) {
    // A fresh page each time: a change of address alone would keep the last focus.
    await page.goto('about:blank');
    await ready(page, path);
    const stops: { name: string; ring: boolean }[] = [];
    for (let i = 0; i < expected.length; i++) {
      await page.keyboard.press('Tab');
      stops.push(await focused(page));
    }
    // A link's name may run on (a title followed by its description): compare its start.
    stops.forEach((stop, i) => {
      expect(stop.name.startsWith(expected[i]!), `${path}: stop ${i + 1} is "${stop.name}"`).toBe(
        true,
      );
    });
    expect(
      stops.filter((s) => !s.ring).map((s) => s.name),
      path,
    ).toEqual([]);
  }
});

test('under reduced motion the camera cuts and the scene holds still; otherwise it travels', async ({
  page,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The resolution is pinned: on a slow test machine the governor would lower it mid-test.
  await ready(page, '/?quality=off');
  const canvas = page.locator('canvas');
  await page.keyboard.press('2');
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER.at(-2)!.id}$`));
  // A traveling camera would still be on its way at the first of these.
  await page.waitForTimeout(400);
  const early = await canvas.screenshot();
  await page.waitForTimeout(1500);
  const late = await canvas.screenshot();
  expect(early.equals(late)).toBe(true);

  // The same move without reduced motion travels.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ready(page, '/?quality=off');
  await page.waitForTimeout(2500);
  await page.keyboard.press('3');
  await page.waitForTimeout(250);
  const moving = await canvas.screenshot();
  await page.waitForTimeout(2500);
  expect(moving.equals(await canvas.screenshot())).toBe(false);
});

test('text over the scene meets AA contrast in every kind of view, and while driving', async ({
  page,
}) => {
  // Several pages or many moves, each drawn on the CPU.
  test.slow();
  for (const path of [
    '/',
    '/#/drive',
    '/#/career',
    `/#/career/${CAREER.at(-1)!.id}`,
    '/#/projects',
    `/#/projects/${PROJECTS[0]!.name}`,
    '/#/contact',
  ]) {
    await ready(page, path);
    // Let the arrival and the cross-fade finish: a half-faded layer is not what is read.
    await page.waitForTimeout(2500);
    expect(await contrastFailures(page), path).toEqual([]);
  }

  // The Drive hint, the mini-map and the key list.
  await ready(page, '/#/drive');
  await page.keyboard.down('ArrowUp');
  await expect(page.getByRole('navigation', { name: 'Map' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(1500);
  expect(await contrastFailures(page)).toEqual([]);
  await page.keyboard.press('Shift+Slash');
  await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();
  expect(await contrastFailures(page)).toEqual([]);
});
