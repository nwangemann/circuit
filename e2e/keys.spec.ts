import { expect, test } from '@playwright/test';

test('the keys move through the sections and back home', async ({ page }) => {
  await page.goto('/');
  const status = page.getByRole('status');
  await expect(status).toHaveText(/^Home/);

  const steps: [string, RegExp, RegExp][] = [
    ['2', /#\/career$/, /^Career: all 7 stops/],
    ['ArrowRight', /#\/career\/origins$/, /stop 1 of 7$/],
    ['ArrowRight', /#\/career\/promineo$/, /stop 2 of 7$/],
    ['Escape', /#\/career$/, /^Career: all 7 stops/],
    ['Escape', /#\/$/, /^Home/],
  ];
  for (const [key, address, said] of steps) {
    await page.keyboard.press(key);
    await expect(page).toHaveURL(address);
    await expect(status).toHaveText(said);
  }
});

test('the dock marks the current section and is reachable with Tab', async ({ page }) => {
  await page.goto('/#/projects/solar');
  const dock = page.getByRole('navigation', { name: 'Sections' });
  await expect(dock.getByRole('link', { name: 'Projects' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Tab until a dock link has focus; it must be within the first few stops.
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
