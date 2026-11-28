import { expect, test } from '@playwright/test';
import { CAREER } from '../src/content/resume.ts';

// The career is visited from the current role back in time: Career opens at the current role.
const VISIT = CAREER.toReversed();
const stopAt = (i: number) => new RegExp(`#/career/${VISIT[i]!.id}$`);

test('the keys move through the sections and back home', async ({ page }) => {
  await page.goto('/?perf');
  // The perf overlay's <output> is a status too: take the status line itself.
  const status = page.locator('p[role=status]');
  await expect(status).toHaveText(/^Home/);

  const steps: [string, RegExp, RegExp][] = [
    ['2', stopAt(0), /stop 1 of 7$/],
    ['ArrowRight', stopAt(1), /stop 2 of 7$/],
    ['ArrowRight', stopAt(2), /stop 3 of 7$/],
    ['ArrowLeft', stopAt(1), /stop 2 of 7$/],
    ['Escape', /#\/career$/, /^Career: all 7 stops/],
    ['Escape', /#\/$/, /^Home/],
  ];
  for (const [key, address, said] of steps) {
    await page.keyboard.press(key);
    await expect(page).toHaveURL(address);
    await expect(status).toHaveText(said);
  }

  // From a place, holding the brake (or the throttle) drives away: back to the home route.
  // The scene must be drawing first: a key pressed before it listens is lost.
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  await page.keyboard.press('2');
  await expect(page).toHaveURL(stopAt(0));
  await page.keyboard.down('KeyS');
  await expect(page).toHaveURL(/#\/$/, { timeout: 10_000 });
  await page.keyboard.up('KeyS');
  await expect(status).toHaveText(/^Home/);
});

test('keys are matched by position, and a focused control keeps Enter and Space', async ({
  page,
}) => {
  await page.goto('/?perf#/career');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  // D steps on a visit (it steers only while driving).
  // From the overview, onward opens the current role.
  await page.keyboard.press('KeyD');
  await expect(page).toHaveURL(stopAt(0));
  await page.keyboard.press('KeyA');
  await page.keyboard.press('KeyH');
  await expect(page).toHaveURL(/#\/$/);
  // Enter on a focused dock link follows the link; it is not taken as "open the place".
  const dock = page.getByRole('navigation', { name: 'Sections' });
  await dock.getByRole('link', { name: 'Contact' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/contact$/);
});

test('the dock marks the current section and is reachable with Tab', async ({ page }) => {
  await page.goto('/#/projects/solar');
  const dock = page.getByRole('navigation', { name: 'Sections' });
  await expect(dock.getByRole('link', { name: 'Projects' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Once the resume has left the page, Tab until a dock link has focus; it must be within the
  // first few stops.
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  const focused = dock.locator('a:focus');
  for (let i = 0; i < 6 && (await focused.count()) === 0; i++) {
    await page.keyboard.press('Tab');
  }
  await expect(focused).toHaveCount(1);
  await expect(focused).toHaveCSS('outline-style', 'solid');

  await dock.getByRole('link', { name: 'Contact' }).click();
  await expect(page).toHaveURL(/#\/contact$/);
  await expect(dock.getByRole('link', { name: 'Contact' })).toHaveAttribute('aria-current', 'page');
});

test('the plain resume links back to the 3D view and within itself', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Plain resume' }).click();
  await expect(page).toHaveURL(/\?plain$/);
  const nav = page.getByRole('navigation', { name: 'On this page' });
  for (const name of ['Career', 'Projects', 'Skills', 'Contact']) {
    await expect(nav.getByRole('link', { name })).toHaveAttribute('href', `#${name.toLowerCase()}`);
  }
  await nav.getByRole('link', { name: '3D view' }).click();
  await expect(page.locator('canvas')).toBeVisible();
});

test('? shows the key list, and Escape hides it without leaving the place', async ({ page }) => {
  await page.goto('/#/career');
  await expect(page.getByRole('complementary', { name: 'Career' })).toBeVisible();
  const list = page.getByRole('dialog', { name: 'Keys' });
  await expect(list).toHaveCount(0);
  await page.keyboard.press('Shift+Slash');
  await expect(list).toBeVisible();
  await expect(list.getByRole('heading', { name: 'Keys' })).toBeFocused();
  await expect(list).toContainText('Back to the garage');
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL(/#\/career$/);
  await page.keyboard.press('Shift+Slash');
  await list.getByRole('button', { name: 'Close' }).click();
  await expect(list).toHaveCount(0);
});
