/// <reference lib="dom" />
// One check reads an element's scroll width in the page, so this file needs the DOM types.
import { expect, test, type Locator } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';
import { CAREER } from '../src/content/resume.ts';
import { contrastFailures } from './contrast.ts';

// On a phone (375 × 812, touch): nothing in the interface overlaps, every target is large
// enough for a thumb, panels are sheets, a swipe steps between stops and a drag drives.
// Copied from trail and adapted to this world.

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

type Box = { x: number; y: number; width: number; height: number };

async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox();
  if (!b) throw new Error(`no box for ${String(l)}`);
  return b;
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectApart(named: Record<string, Locator>) {
  const names = Object.keys(named);
  const boxes = await Promise.all(names.map((n) => box(named[n]!)));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlap(boxes[i]!, boxes[j]!), `${names[i]} overlaps ${names[j]}`).toBe(false);
    }
  }
}

async function expectThumbSized(controls: Locator) {
  for (const control of await controls.all()) {
    const b = await box(control);
    expect(b.height, (await control.textContent()) ?? '').toBeGreaterThanOrEqual(44);
    expect(b.width, (await control.textContent()) ?? '').toBeGreaterThanOrEqual(44);
  }
}

test('the current role in a sheet: the corner links and the dock stay apart and inside', async ({
  page,
}) => {
  await page.goto(`/#/career/${CAREER.at(-1)!.id}`);
  const dock = page.getByRole('navigation', { name: 'Sections' });
  await expect(dock).toBeVisible();
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  const sheet = page.getByRole('complementary', { name: 'Career stop' });
  await expect(sheet.getByRole('heading', { level: 2 })).toBeInViewport();
  const plain = page.getByRole('link', { name: 'Plain resume' });
  const about = page.getByRole('button', { name: 'About' });
  await expectApart({ about, plain, dock });
  await expectThumbSized(about);
  for (const part of [sheet, dock, plain]) {
    const b = await box(part);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(375);
  }
  await expectThumbSized(dock.getByRole('link'));
  await expectThumbSized(plain);
  expect(await contrastFailures(page)).toEqual([]);
  // The page itself never scrolls sideways.
  expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(375);
});

test('Drive on a phone: the touch hint, the map and the dock, and nothing else', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  const dock = page.getByRole('navigation', { name: 'Sections' });
  await dock.getByRole('link', { name: 'Drive' }).tap();
  await expect(page).toHaveURL(/#\/drive$/);
  const hint = page.locator('.drive-hint');
  await expect(hint).toHaveText('Drag to drive, or open a section below.');
  const map = page.getByRole('navigation', { name: 'Map' });
  await expect(map).toBeVisible();
  await expect(page.getByRole('complementary')).toHaveCount(0);
  const plain = page.getByRole('link', { name: 'Plain resume' });
  const about = page.getByRole('button', { name: 'About' });
  await expectApart({ hint, about, plain, map, dock });
  for (const part of [hint, map, dock]) {
    const b = await box(part);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(375);
  }
  expect(await contrastFailures(page)).toEqual([]);
});

test('a stop, a project and contact open as sheets with their buttons clear of the dock', async ({
  page,
}) => {
  // Five pages in turn, each drawn on the CPU.
  test.slow();
  for (const [path, name] of [
    ['/#/career/extra-space-lead', 'Career stop'],
    [`/#/projects/${PROJECTS[0]!.name}`, 'Project'],
    ['/#/contact', 'Contact'],
    ['/#/career', 'Career'],
    ['/#/projects', 'Projects'],
  ] as const) {
    await page.goto(path);
    const panel = page.getByRole('complementary', { name, exact: true });
    await expect(panel).toBeVisible();
    await expect(page.locator('.resume-layer')).toHaveCount(0);
    await page.waitForTimeout(1500);
    // The sheet runs under the dock by design; its heading, text and buttons do not.
    await expectApart({
      plain: page.getByRole('link', { name: 'Plain resume' }),
      heading: panel.locator('.panel-header h2'),
      body: panel.locator('.panel-body'),
      // Contact has no row of buttons: its Close sits in the sheet's top corner.
      buttons: panel.locator('.panel-footer, .panel-close.corner'),
      dock: page.getByRole('navigation', { name: 'Sections' }),
    });
    const b = await box(panel);
    expect(b.width).toBe(375);
    // About 45 % of the window, as the camera assumes (`PANEL.sheetFraction`).
    expect(b.height / 812).toBeGreaterThan(0.43);
    expect(b.height / 812).toBeLessThan(0.47);
    await expectThumbSized(panel.locator('.panel-footer button, .panel-close.corner'));
    // Links in the text. The lap chart's markers are small; Previous and Next do the same job.
    await expectThumbSized(panel.locator('.panel-body a:not(svg a)'));
    expect(await contrastFailures(page), path).toEqual([]);
    expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(375);
  }
});

test('a swipe on the scene steps to the next stop', async ({ page }) => {
  await page.goto('/#/career/hovrtek');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page.locator('p[role=status]')).toHaveText(/stop 3 of 7$/);
  // A finger drawn from right to left across the scene above the sheet: the next stop, which
  // is the one after it in time.
  const swipe = `(() => {
    const el = document.querySelector('canvas');
    const fire = (type, x) => el.dispatchEvent(new PointerEvent(type, {
      bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 180,
    }));
    fire('pointerdown', 300);
    for (let x = 280; x >= 80; x -= 20) fire('pointermove', x);
    fire('pointerup', 80);
  })()`;
  await page.evaluate(swipe);
  await expect(page).toHaveURL(/#\/career\/busyhuman$/);
});

/** A touch pointer event on the scene, as a script for the page. */
const fire = (type: string, y: number) => `(() => {
  document.querySelector('#scene').dispatchEvent(new PointerEvent('${type}', {
    bubbles: true, pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: ${y},
  }));
})()`;

test('a drag on the scene shows the stick and drives the car out of the garage', async ({
  page,
}) => {
  await page.goto('/?perf&quality=off#/drive');
  const perf = page.locator('output.perf');
  await expect(perf).toHaveAttribute('data-frames', /[1-9]/);
  const start = Number(await perf.getAttribute('data-x'));
  // A thumb put down on the scene and pushed up the screen, and held there.
  await page.evaluate(fire('pointerdown', 420));
  for (let y = 410; y >= 350; y -= 10) await page.evaluate(fire('pointermove', y));
  await expect(page.locator('.joystick-floating')).toHaveAttribute('data-active', 'true');
  await expect
    .poll(async () => Number(await perf.getAttribute('data-x')), { timeout: 30_000 })
    .toBeLessThan(start - 5);
  await page.evaluate(fire('pointerup', 350));
  await expect(page.locator('.joystick-floating')).toHaveAttribute('data-active', 'false');
  // Still driving: a drag is not a tap on the garage.
  await expect(page.locator('p[role=status]')).toHaveText(/^Drive/);
});

test('the landing on a phone: the card is in view and its destinations are thumb-sized', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const card = page.getByRole('region', { name: 'Introduction' });
  await expect(card).toBeVisible();
  const b = await box(card);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(375);
  await expectThumbSized(card.getByRole('navigation', { name: 'Sections' }).getByRole('link'));
});
