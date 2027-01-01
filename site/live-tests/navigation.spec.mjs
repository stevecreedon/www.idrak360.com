// The navigation bar, which is the same on every page.
import { expect, test } from '@playwright/test';
import { HEADING, open } from './browser.mjs';
import { SITE } from './visitor.mjs';

const GREEN = 'rgb(55, 92, 80)';
const CREAM = 'rgb(248, 244, 233)';

for (const [name, path, status] of [['the homepage', '/', 200], ['the 404 page', '/nothing-here', 404]]) {
  for (const width of [1280, 390]) {
    test(`${name} has a green bar with one cream Home link at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 300 });
      await open(page, path, status);
      const bar = page.getByRole('navigation');
      const link = bar.getByRole('link');
      await expect(link).toHaveText(['Home']);
      await expect(link).toBeVisible();
      await expect(bar).toHaveCSS('background-color', GREEN);
      await expect(link).toHaveCSS('color', CREAM);
      expect(await bar.boundingBox()).toMatchObject({ x: 0, y: 0, width });
      expect((await link.boundingBox()).x).toBeLessThan(width * 0.1);

      await page.evaluate(() => window.scrollTo(0, 250));
      await expect(bar).not.toBeInViewport();
    });
  }

  test(`Home on ${name} opens the homepage with a mouse`, async ({ page }) => {
    await open(page, path, status);
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page).toHaveURL(`${SITE}/`);
    await expect(page.locator('h1')).toHaveText([HEADING]);
  });

  test(`Home on ${name} opens the homepage with the keyboard, and shows that it is selected`, async ({ page }) => {
    await open(page, path, status);
    const link = page.getByRole('link', { name: 'Home', exact: true });
    await expect(link).toHaveCSS('outline-style', 'none');
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS('outline-style', 'solid');
    await expect(link).toHaveCSS('outline-color', CREAM);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${SITE}/`);
    await expect(page.locator('h1')).toHaveText([HEADING]);
  });
}
