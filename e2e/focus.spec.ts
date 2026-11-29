import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';
import { PROFILE } from '../src/content/resume.ts';

// One set of controls while driving: in the paddock the project whose slice the car is in is
// in focus by itself, and everything a driver may want to do can be done from the keys.

const card = (page: Page) => page.getByRole('region', { name: 'Project in focus' });

/**
 * Puts the car in a project's slice of the paddock, driving: opens the project (the car is
 * parked before its bay), holds the throttle just long enough to drive away, and brakes.
 */
async function driveFrom(page: Page, name: string) {
  await page.goto(`/?perf&quality=off#/projects/${name}`);
  const perf = page.locator('output.perf');
  await expect(perf).toHaveAttribute('data-frames', /[1-9]/);
  // The car has reached this project's box (it glides there from a neighbouring bay).
  await expect(perf).toHaveAttribute('data-zone', `#/projects/${name}`);
  await page.waitForTimeout(600);
  await page.keyboard.down('KeyW');
  await expect(page).toHaveURL(/#\/drive$/);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(250);
  await page.keyboard.up('KeyS');
}

/** Answers every request to another site with a blank page: the tests go nowhere outside. */
async function stayHome(page: Page) {
  await page
    .context()
    .route(/^https?:\/\/(?!localhost)/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<title>elsewhere</title>' }),
    );
}

test('driving in each slice of the paddock puts its project in focus', async ({ page }) => {
  // Six projects in turn, each drawn on the CPU.
  test.slow();
  for (const [i, project] of PROJECTS.entries()) {
    await driveFrom(page, project.name);
    await expect(card(page)).toBeVisible();
    await expect(card(page)).toContainText(project.title);
    await expect(card(page)).toContainText(`Bay ${i + 1} of ${PROJECTS.length}`);
    // Still driving: the address is Drive, no panel is open, and the keys are the car's.
    await expect(page).toHaveURL(/#\/drive$/);
    await expect(page.getByRole('complementary')).toHaveCount(0);
    expect(await page.evaluate('document.activeElement === document.body')).toBe(true);
  }
});

test('the car keeps driving under the focus card, and leaving the paddock clears it', async ({
  page,
}) => {
  await driveFrom(page, PROJECTS[2]!.name);
  await expect(card(page)).toBeVisible();
  const perf = page.locator('output.perf');
  const where = async () =>
    `${await perf.getAttribute('data-x')},${await perf.getAttribute('data-z')}`;
  const before = await where();
  await page.keyboard.down('ArrowUp');
  await expect.poll(where, { timeout: 30_000 }).not.toBe(before);
  await expect
    .poll(async () => Number(await perf.getAttribute('data-speed')), { timeout: 30_000 })
    .toBeGreaterThan(3);
  await page.keyboard.up('ArrowUp');
  // A project is in focus the whole time the car is on the pad (which one changes as it moves).
  await expect(card(page)).toBeVisible();
  // Back to the garage, from the keys: off the pad, nothing is in focus.
  await page.keyboard.press('KeyR');
  await expect(card(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/drive$/);
});

test('driving through the paddock adds nothing to history', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('/?perf&quality=off#/drive');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  // By a key to a project, then away by the throttle: the focus card comes and goes with no
  // entry of its own.
  await page.keyboard.press('3');
  await expect(page).toHaveURL(/#\/projects$/);
  await page.keyboard.down('KeyW');
  await expect(page).toHaveURL(/#\/drive$/);
  await expect(card(page)).toBeVisible();
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyR');
  await expect(card(page)).toHaveCount(0);
  // Two presses of Back leave the site: the page itself and the one move made with a control.
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('Enter opens the project in focus, and its links open with O and L, all from the keys', async ({
  page,
}) => {
  await stayHome(page);
  const project = PROJECTS.find((p) => p.homepage)!;
  await driveFrom(page, project.name);
  await expect(card(page)).toContainText(project.title);

  // A link needs its own key: nothing has opened by itself.
  expect(page.context().pages()).toHaveLength(1);
  const [repository] = await Promise.all([
    page.context().waitForEvent('page'),
    page.keyboard.press('KeyO'),
  ]);
  await repository.waitForLoadState();
  expect(repository.url()).toBe(project.url);
  await repository.close();
  const [live] = await Promise.all([
    page.context().waitForEvent('page'),
    page.keyboard.press('KeyL'),
  ]);
  await live.waitForLoadState();
  expect(live.url().replace(/\/$/, '')).toBe(project.homepage!.replace(/\/$/, ''));
  await live.close();

  // Enter: the full panel, with the car parked at the bay.
  await page.bringToFront();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`#/projects/${project.name}$`));
  const panel = page.getByRole('complementary', { name: 'Project' });
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(project.title);
  // The same keys work in the panel.
  const [again] = await Promise.all([
    page.context().waitForEvent('page'),
    page.keyboard.press('KeyO'),
  ]);
  await again.waitForLoadState();
  expect(again.url()).toBe(project.url);
  await again.close();
});

test('the contact links open with O and L, and nothing opens by itself', async ({ page }) => {
  await stayHome(page);
  await page.goto('/?perf#/drive');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  await page.keyboard.press('4');
  await expect(page.getByRole('complementary', { name: 'Contact' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.context().pages()).toHaveLength(1);
  for (const [key, link] of [
    ['KeyO', PROFILE.links[0]!],
    ['KeyL', PROFILE.links[1]!],
  ] as const) {
    const [opened] = await Promise.all([
      page.context().waitForEvent('page'),
      page.keyboard.press(key),
    ]);
    await opened.waitForLoadState();
    expect(opened.url().replace(/\/$/, '')).toBe(link.href.replace(/\/$/, ''));
    await opened.close();
    await page.bringToFront();
  }
});

test('every control that has a key shows it', async ({ page }) => {
  await page.goto('/#/career/hovrtek');
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  const dock = page.getByRole('navigation', { name: 'Sections' });
  for (const [i, name] of ['Drive', 'Career', 'Projects', 'Contact'].entries()) {
    const link = dock.getByRole('link', { name });
    await expect(link.locator('kbd')).toHaveText(String(i + 1));
    await expect(link).toHaveAttribute('aria-keyshortcuts', String(i + 1));
    // The key is not part of the link's name.
    await expect(link).toHaveAccessibleName(name);
  }
  const panel = page.getByRole('complementary', { name: 'Career stop' });
  await expect(panel.getByRole('button', { name: 'Previous' }).locator('kbd')).toHaveText('←');
  await expect(panel.getByRole('button', { name: 'Next' }).locator('kbd')).toHaveText('→');
  await expect(panel.locator('.panel-keys')).toContainText('hold to drive away');
  // The Keys button does what ? does.
  await page.getByRole('button', { name: 'Keys' }).click();
  const list = page.getByRole('dialog', { name: 'Keys' });
  await expect(list).toBeVisible();
  await expect(list).toContainText('Open the first or second link shown');
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
});

for (const width of [320, 375]) {
  test(`the dock fits a ${width} px window, with its labels whole`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/#/contact');
    await expect(page.locator('.resume-layer')).toHaveCount(0);
    const dock = page.getByRole('navigation', { name: 'Sections' });
    const box = (await dock.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    for (const link of await dock.getByRole('link').all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('the focus card shows in the paddock without key hints, and its links can be tapped', async ({
    page,
  }) => {
    const project = PROJECTS[1]!;
    // Opened by its link and closed with a tap: the car is left before the bay, driving.
    await page.goto(`/?perf&quality=off#/projects/${project.name}`);
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
    await expect(page.locator('.resume-layer')).toHaveCount(0);
    await page
      .getByRole('complementary', { name: 'Project' })
      .getByRole('button', { name: 'Close' })
      .tap();
    await expect(page).toHaveURL(/#\/drive$/);
    await expect(card(page)).toBeVisible();
    await expect(card(page)).toContainText(project.title);
    await expect(card(page).locator('kbd').first()).toBeHidden();
    await expect(card(page).getByRole('link', { name: 'Repository' })).toHaveAttribute(
      'href',
      /^https:\/\/github\.com\//,
    );
    const box = (await card(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });
});
