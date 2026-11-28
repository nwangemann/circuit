import { expect, test } from '@playwright/test';
import { CAREER } from '../src/content/resume.ts';

test('a career stop shows its panel, and Next and Previous step through the laps', async ({
  page,
}) => {
  await page.goto('/#/career/hovrtek');
  const panel = page.getByRole('complementary', { name: 'Career stop' });
  const stop = CAREER.find((s) => s.id === 'hovrtek')!;
  const at = CAREER.indexOf(stop);
  await expect(panel.getByRole('heading', { name: stop.role })).toBeVisible();
  await expect(panel).toContainText(`Lap ${at + 1} of ${CAREER.length}`);
  await expect(panel).toContainText(stop.organisation);
  await expect(panel).toContainText(stop.growth);

  await panel.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[at + 1]!.id}$`));
  await expect(panel.getByRole('heading', { name: CAREER[at + 1]!.role })).toBeVisible();
  await panel.getByRole('button', { name: 'Previous' }).click();
  await panel.getByRole('button', { name: 'Previous' }).click();
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[at - 1]!.id}$`));

  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(panel).toHaveCount(0);
});

test('the career overview lists every stop as a link to its lap', async ({ page }) => {
  await page.goto('/#/career');
  const panel = page.getByRole('complementary', { name: 'Career' });
  const links = panel.getByRole('listitem').getByRole('link');
  await expect(links).toHaveCount(CAREER.length);
  for (const [i, stop] of CAREER.entries()) {
    await expect(links.nth(i)).toHaveAttribute('href', `#/career/${stop.id}`);
    await expect(links.nth(i)).toContainText(stop.role);
  }
  await links.nth(2).click();
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[2]!.id}$`));
});

test('opened from the keyboard, focus moves to the panel heading and Close returns it to the dock', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  await page.keyboard.press('2');
  await page.keyboard.press('ArrowRight');
  const heading = page
    .getByRole('complementary', { name: 'Career stop' })
    .getByRole('heading', { name: CAREER[0]!.role });
  await expect(heading).toBeFocused();
  // The side arrows still step from inside the panel.
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[1]!.id}$`));
  // Tab to Close and press it: back to driving, focus on the dock's Home link.
  const close = page.getByRole('button', { name: 'Close' });
  for (let i = 0; i < 12 && !(await close.evaluate((el) => el.matches(':focus'))); i++) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/$/);
  await expect(
    page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Home' }),
  ).toBeFocused();
});
