import { expect, test } from '@playwright/test';
import { CAREER, PROFILE } from '../src/content/resume.ts';
import { contrastFailures } from './contrast.ts';

const CURRENT = CAREER.at(-1)!;

// Reduced motion: the opening show does not play, so the card shows at once.
test.use({ reducedMotion: 'reduce' });

test('the landing shows the title card, with the dock as its destinations', async ({ page }) => {
  await page.goto('/?landing&perf');
  const card = page.getByRole('region', { name: 'Introduction' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Interactive resume');
  await expect(card).toContainText(PROFILE.name);
  await expect(card).toContainText(PROFILE.title);
  const now = card.getByRole('link', { name: /Current role/ });
  await expect(now).toHaveAttribute('href', `#/career/${CURRENT.id}`);
  await expect(now).toContainText(`${CURRENT.role}, ${CURRENT.organisation}`);
  const dock = card.getByRole('navigation', { name: 'Sections' });
  await expect(dock.getByRole('link')).toHaveText([/Drive/, /Career/, /Projects/, /Contact/]);
  // One dock on the page, and the corner title gives way to the card.
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(1);
  await expect(page.locator('.title-block')).toHaveCount(0);
  expect(await contrastFailures(page)).toEqual([]);

  // Tab reaches the role line, then the four destinations, then the corner.
  await page.locator('body').focus();
  const order = ['Current role', 'Drive', 'Career', 'Projects', 'Contact', 'Keys'];
  for (const name of order) {
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toContainText(name);
  }
});

test('a destination leaves the landing and the dock goes back to the foot', async ({ page }) => {
  await page.goto('/?landing&perf');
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
