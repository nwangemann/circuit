import { expect, test } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';
import { CAREER } from '../src/content/resume.ts';
import { contrastFailures } from './contrast.ts';

// Laps run with time: lap 1 is the first role and the last lap the current one, where Career
// opens. The overview lists the stops newest first.
const NEWEST = CAREER.toReversed();

test('a career stop shows its panel, Next and Previous step through the laps, and the overview and lap chart link every stop', async ({
  page,
}) => {
  await page.goto('/#/career/hovrtek');
  const panel = page.getByRole('complementary', { name: 'Career stop' });
  const stop = CAREER.find((s) => s.id === 'hovrtek')!;
  const at = CAREER.indexOf(stop);
  await expect(panel.getByRole('heading', { name: stop.role })).toBeVisible();
  await expect(panel).toContainText(`Lap ${at + 1} of ${CAREER.length}`);
  await expect(panel).toContainText(stop.organization);
  await expect(panel).toContainText(stop.growth);

  // The lap chart links every stop by name, and marks the open one.
  const chart = page.getByRole('group', { name: /^Lap chart/ });
  const chartLinks = chart.getByRole('link');
  await expect(chartLinks).toHaveCount(CAREER.length);
  for (const [i, s] of CAREER.entries()) {
    await expect(chartLinks.nth(i)).toHaveAttribute('href', `#/career/${s.id}`);
    await expect(chartLinks.nth(i)).toHaveAccessibleName(
      `Lap ${i + 1}: ${s.role}, ${s.organization}`,
    );
  }
  await expect(chartLinks.nth(at)).toHaveAttribute('aria-current', 'page');

  await panel.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[at + 1]!.id}$`));
  await expect(panel.getByRole('heading', { name: CAREER[at + 1]!.role })).toBeVisible();
  await panel.getByRole('button', { name: 'Previous' }).click();
  await panel.getByRole('button', { name: 'Previous' }).click();
  await expect(page).toHaveURL(new RegExp(`#/career/${CAREER[at - 1]!.id}$`));

  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/#\/drive$/);
  await expect(panel).toHaveCount(0);

  // The overview lists every stop as a link to its lap, newest first.
  await page.goto('/#/career');
  const overview = page.getByRole('complementary', { name: 'Career' });
  const links = overview.getByRole('listitem').getByRole('link');
  await expect(links).toHaveCount(CAREER.length);
  for (const [i, s] of NEWEST.entries()) {
    await expect(links.nth(i)).toHaveAttribute('href', `#/career/${s.id}`);
    await expect(links.nth(i)).toContainText(s.role);
    await expect(links.nth(i)).toContainText(`Lap ${CAREER.length - i}`);
  }
  await links.nth(2).click();
  await expect(page).toHaveURL(new RegExp(`#/career/${NEWEST[2]!.id}$`));
});

test(
  'opened from the keyboard, focus moves to the panel heading and Close returns it to the dock',
  { tag: '@critical' },
  async ({ page }) => {
    // Many key presses in one page, each waiting on a page that draws on the CPU.
    test.slow();
    await page.goto('/#/drive');
    await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
    // Career opens at the current role, the last lap, with focus on its heading; Next is off there.
    await page.keyboard.press('2');
    const stopPanel = page.getByRole('complementary', { name: 'Career stop' });
    const heading = stopPanel.getByRole('heading', { name: CAREER.at(-1)!.role });
    await expect(heading).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`#/career/${CAREER.at(-1)!.id}$`));
    await expect(stopPanel).toContainText(`Lap ${CAREER.length} of ${CAREER.length}`);
    await expect(stopPanel.getByRole('button', { name: 'Next' })).toBeDisabled();
    await expect(stopPanel.getByRole('button', { name: 'Previous' })).toBeEnabled();
    // The side arrows still step from inside the panel: back in time.
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(new RegExp(`#/career/${CAREER.at(-2)!.id}$`));
    // Tab to Close and press it: into Drive, focus on the dock's Drive link.
    const close = page.getByRole('button', { name: 'Close' });
    for (let i = 0; i < 12 && !(await close.evaluate((el) => el.matches(':focus'))); i++) {
      await page.keyboard.press('Tab');
    }
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/drive$/);
    await expect(
      page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Drive' }),
    ).toBeFocused();

    // Contact opened by its key: focus goes to the first link, then the second, then Close.
    await page.keyboard.press('4');
    const contact = page.getByRole('complementary', { name: 'Contact' });
    const contactLinks = contact.getByRole('listitem').getByRole('link');
    await expect(contactLinks.nth(0)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(contactLinks.nth(1)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(contact.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/drive$/);
  },
);

test('every project panel links to its repository and live page, in a new tab, and the overview links every bay', async ({
  page,
}) => {
  await page.goto('/#/projects');
  const overview = page
    .getByRole('complementary', { name: 'Projects' })
    .getByRole('listitem')
    .getByRole('link');
  await expect(overview).toHaveCount(PROJECTS.length);
  for (const [i, project] of PROJECTS.entries()) {
    await expect(overview.nth(i)).toHaveAttribute('href', `#/projects/${project.name}`);
    await expect(overview.nth(i)).toContainText(project.title);
  }
  for (const project of PROJECTS) {
    await page.goto(`/#/projects/${project.name}`);
    const panel = page.getByRole('complementary', { name: 'Project' });
    await expect(panel.getByRole('heading', { name: project.title })).toBeVisible();
    await expect(panel).toContainText(project.description);
    const repo = panel.getByRole('link', { name: 'Repository' });
    await expect(repo).toHaveAttribute('href', project.url);
    await expect(repo).toHaveAttribute('target', '_blank');
    await expect(repo).toHaveAttribute('rel', 'noopener noreferrer');
    const live = panel.getByRole('link', { name: 'Live page' });
    if (project.homepage) {
      await expect(live).toHaveAttribute('href', project.homepage);
      await expect(live).toHaveAttribute('rel', 'noopener noreferrer');
    } else {
      await expect(live).toHaveCount(0);
    }
  }
});

test('the mini-map shows in Drive, with the car and links to the three places', async ({
  page,
}) => {
  await page.goto('/?perf');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  const map = page.getByRole('navigation', { name: 'Map' });
  // Not at a place: the default view is Career.
  await expect(map).toHaveCount(0);
  await page.keyboard.press('1');
  await expect(map).toBeVisible();
  // Career opens at the current role; the other two at their overviews.
  for (const [name, href] of [
    ['Career', `#/career/${CAREER.at(-1)!.id}`],
    ['Projects', '#/projects'],
    ['Contact', '#/contact'],
  ] as const) {
    await expect(map.getByRole('link', { name })).toHaveAttribute('href', href);
  }
  await expect(map.locator('.track-map-car')).toHaveAttribute('transform', /^translate\(/);
  await map.getByRole('link', { name: 'Contact' }).click();
  await expect(page).toHaveURL(/#\/contact$/);
});

test('About opens a dialog that holds the keyboard, and Escape closes it without moving', async ({
  page,
}) => {
  await page.goto('/#/career/hovrtek');
  await expect(page.locator('p[role=status]')).toHaveText(/stop 3 of 7$/);
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  const about = page.getByRole('button', { name: 'About' });
  await about.click();
  const dialog = page.getByRole('dialog', { name: 'About this site' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('three.js');
  await expect(dialog).toContainText('no trackers');
  await expect(dialog).toContainText('no physics engine');
  // The scene's keys are off while the dialog is open: no step, no section, no driving away.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('2');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyW');
  await expect(page).toHaveURL(/#\/career\/hovrtek$/);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/#\/career\/hovrtek$/);
  await expect(about).toBeFocused();

  // The dialog meets AA contrast and holds focus: Tab never reaches the page behind it.
  await about.click();
  await expect(dialog).toBeVisible();
  expect(await contrastFailures(page)).toEqual([]);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    const where = await dialog.evaluate((d) =>
      d.contains(document.activeElement) || document.activeElement === document.body
        ? 'dialog'
        : (document.activeElement?.textContent ?? 'elsewhere'),
    );
    expect(where).toBe('dialog');
  }
});
