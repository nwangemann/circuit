import { expect, test } from '@playwright/test';

test('the plain resume loads with every section', { tag: '@critical' }, async ({ page }) => {
  await page.goto('/?plain');
  await expect(page.getByRole('heading', { level: 1, name: 'Nathan Wangemann' })).toBeVisible();
  for (const name of ['Career', 'Skills', 'Contact']) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'github.com/nwangemann' })).toBeVisible();
  // It links within itself, and to the 3D view.
  const nav = page.getByRole('navigation', { name: 'On this page' });
  for (const name of ['Career', 'Skills', 'Contact']) {
    await expect(nav.getByRole('link', { name })).toHaveAttribute('href', `#${name.toLowerCase()}`);
  }
  await nav.getByRole('link', { name: '3D view' }).click();
  await expect(page.locator('canvas')).toBeVisible();
});

test(
  'the scene starts without errors, and a link in another spelling is made canonical',
  { tag: '@critical' },
  async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();
    // The resume has faded out and left the page: one heading remains, the scene's.
    await expect(page.locator('.resume-layer')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Nathan Wangemann/);
    expect(errors).toEqual([]);

    // A link in another spelling is rewritten to the canonical one.
    await page.goto('/#/Career/HOVRTEK/');
    await expect(page).toHaveURL(/#\/career\/hovrtek$/);
    await page.goto('/#/projects/solar');
    await page.goBack();
    await expect(page).toHaveURL(/#\/career\/hovrtek$/);
  },
);
