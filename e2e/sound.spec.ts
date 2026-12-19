import { expect, test } from '@playwright/test';

test('no audio context exists until the Sound button is pressed, and M turns it off', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { made: number; AudioContext: typeof AudioContext };
    w.made = 0;
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        w.made++;
      }
    };
  });
  await page.goto('/?perf&quality=off#/drive');
  await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /[1-9]/);
  const made = () => page.evaluate(() => (window as unknown as { made: number }).made);
  const button = page.getByRole('button', { name: 'Sound' });
  await page.waitForTimeout(500);
  expect(await made()).toBe(0);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(made).toBe(1);
  await page.keyboard.press('m');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
