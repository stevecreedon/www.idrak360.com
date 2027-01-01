// What a visitor sees in a browser. An invalid certificate fails every test.
//
// The homepage's wording is not checked, so that it can be edited freely.
import { expect, test } from '@playwright/test';
import { expectFooter, expectHomepage, expectPhoto, expectStyled, open } from './browser.mjs';

test('the homepage shows only the navigation bar, the story and the footer', async ({ page }) => {
  await open(page, '/', 200);
  await expect(page.locator('nav')).toHaveCount(1);
  await expect(page).toHaveTitle(/\S/);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toBeVisible();
  await expectPhoto(page);
  await expectFooter(page);
  await expectStyled(page);
  await expect(page.locator('section')).toHaveCount(1);
  await expect(page.locator('section .story')).toBeVisible();
  const beside = await page.evaluate(() => {
    const range = document.createRange();
    range.setStartAfter(document.querySelector('nav'));
    range.setEndBefore(document.querySelector('footer'));
    const copy = range.cloneContents();
    copy.querySelectorAll('section, script, style, template').forEach((element) => element.remove());
    return copy.textContent.trim();
  });
  expect(beside, 'nothing is beside the story').toBe('');
  await expect(page.locator('header, input, button:visible')).toHaveCount(0);
});

for (const path of ['/nothing-here', '/nothing/here/at/all', '/nothing-here/', '/nothing-here.html']) {
  test(`${path} shows the 404 page with a link to the homepage`, async ({ page }) => {
    await open(page, path, 404);
    await expect(page.locator('h1')).toHaveText(['Page not found']);
    await expectFooter(page);
    await expectStyled(page);
    await page.getByRole('link', { name: 'Go to the homepage' }).click();
    await expectHomepage(page);
  });
}
