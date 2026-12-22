import { expect, test } from '@playwright/test';
import { CAREER, PROFILE } from '../src/content/resume.ts';
import { GRID } from '../src/core/track.ts';
import { contrastFailures } from './contrast.ts';

const CURRENT = CAREER.at(-1)!;
/** The current role's titles besides `PROFILE.title`, which the card gives once. */
const OTHER_TITLES = CURRENT.role.replace(`${PROFILE.title}, `, '');

// Reduced motion: the opening show does not play, so the card shows at once.
test.use({ reducedMotion: 'reduce' });

test(
  'the site opens on the landing, adding nothing to history, with the dock as its destinations',
  { tag: '@critical' },
  async ({ page }) => {
    // One entry before the site, so one press of Back must leave it.
    await page.goto('about:blank');
    await page.goto('/?perf');
    await expect(page.locator('p[role=status]')).toHaveText(/^Start/);
    // The bare address is left as it is.
    expect(new URL(page.url()).hash).toBe('');
    const card = page.getByRole('region', { name: 'Introduction' });
    await expect(card).toBeVisible();
    await expect(card).not.toContainText('Interactive resume');
    await expect(card).toContainText(PROFILE.name);
    await expect(card).toContainText(PROFILE.title);
    // The title is said once; the role's other titles are the link to it.
    await expect(card.getByText(PROFILE.title, { exact: true })).toHaveCount(1);
    const now = card.getByRole('link', { name: OTHER_TITLES });
    await expect(now).toHaveAttribute('href', `#/career/${CURRENT.id}`);
    await expect(now).toHaveText(`${OTHER_TITLES}, ${CURRENT.organization}`);
    const dock = card.getByRole('navigation', { name: 'Sections' });
    await expect(dock.getByRole('link')).toHaveText([/Drive/, /Career/, /Projects/, /Contact/]);
    // One dock on the page, and the corner title gives way to the card.
    await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(1);
    await expect(page.locator('.title-block')).toHaveCount(0);
    expect(await contrastFailures(page)).toEqual([]);

    // Tab reaches the role line, then the four destinations, then the corner.
    await page.locator('body').focus();
    const order = [OTHER_TITLES, 'Drive', 'Career', 'Projects', 'Contact', 'Sound', 'Keys'];
    for (const name of order) {
      await page.keyboard.press('Tab');
      await expect(page.locator(':focus')).toContainText(name);
    }
    await page.goBack();
    await expect(page).toHaveURL('about:blank');
  },
);

test('a destination opens its route by click or key, leaves the landing, and Escape climbs back', async ({
  page,
}) => {
  test.slow();
  await page.goto('/?perf');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  await page
    .getByRole('region', { name: 'Introduction' })
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('link', { name: /Contact/ })
    .click();
  await expect(page).toHaveURL(/#\/contact$/);
  await expect(page.getByRole('region', { name: 'Introduction' })).toHaveCount(0);

  await page.goto('about:blank');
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
  // With reduced motion there is no show to play again.
  await expect(page.getByRole('button', { name: 'Home' })).toHaveCount(0);
});

test.describe('while the opening show plays', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('Home plays the show again from another route, from the keyboard, and leaves the car on the grid', async ({
    page,
  }) => {
    test.slow();
    await page.goto('/?perf#/drive');
    const perf = page.locator('output.perf');
    await expect(perf).toHaveAttribute('data-frames', /[1-9]/);
    // Drive off, so the car is away from the grid.
    await page.keyboard.down('ArrowUp');
    await expect.poll(async () => Number(await perf.getAttribute('data-speed'))).toBeGreaterThan(3);
    await page.keyboard.up('ArrowUp');

    const home = page.getByRole('button', { name: 'Home' });
    await home.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-show-playing', '');
    await expect(page.getByRole('region', { name: 'Introduction' })).toBeHidden();

    // Skipped, it ends as the first show does: the card up and the car at rest on the grid.
    await page.keyboard.press('Shift');
    await expect(page.locator('html')).not.toHaveAttribute('data-show-playing', '');
    await expect(page.getByRole('region', { name: 'Introduction' })).toBeVisible();
    await expect.poll(async () => Number(await perf.getAttribute('data-x'))).toBeCloseTo(GRID.x, 1);
    expect(Number(await perf.getAttribute('data-z'))).toBeCloseTo(GRID.z, 1);
  });

  test('only the plain resume link shows in the corner', async ({ page }) => {
    await page.goto('/?show=2');
    await expect(page.locator('html')).toHaveAttribute('data-show-playing', '');
    await expect(page.getByRole('link', { name: 'Plain resume' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Keys/ })).toBeHidden();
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
    // The scene shows once its shaders have compiled, which the software renderer does slowly.
    await expect(page.locator('canvas')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/, {
      timeout: 60_000,
    });
    expect(errors).toEqual([]);
  });
});
