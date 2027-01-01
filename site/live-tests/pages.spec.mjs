// What a visitor sees in a browser. An invalid certificate fails every test.
//
// The wording expected is that of this copy of the repository, so a change that
// has not been published yet fails.
import { expect, test } from '@playwright/test';
import { STORY, lettersOf } from '../tests/content.mjs';
import { HEADING, PHOTO, STATEMENT, expectFooter, expectStyled, open } from './browser.mjs';
import { SITE } from './visitor.mjs';

test('the homepage shows only the navigation bar, the story and the footer', async ({ page }) => {
  await open(page, '/', 200);
  await expect(page.locator('nav')).toHaveCount(1);
  await expect(page).toHaveTitle(`Idrak360 — ${HEADING}`);
  await expect(page.locator('h1')).toHaveText([HEADING]);
  await expect(page.locator('h1')).toBeVisible();
  const photo = page.getByRole('img', { name: PHOTO, exact: true });
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  await expectFooter(page);
  await expectStyled(page);

  const story = await page.evaluate(() => {
    const range = document.createRange();
    range.setStartAfter(document.querySelector('nav'));
    range.setEndBefore(document.querySelector('footer'));
    const copy = range.cloneContents();
    copy.querySelectorAll('script, style, template').forEach((element) => element.remove());
    return copy.textContent;
  });
  expect(lettersOf(story)).toBe(lettersOf(STATEMENT + HEADING) + STORY);
  await expect(page.locator('header, input, button:visible')).toHaveCount(0);
});

for (const path of ['/nothing-here', '/nothing/here/at/all', '/nothing-here/', '/nothing-here.html']) {
  test(`${path} shows the 404 page with a link to the homepage`, async ({ page }) => {
    await open(page, path, 404);
    await expect(page.locator('h1')).toHaveText(['Page not found']);
    await expectFooter(page);
    await expectStyled(page);
    await page.getByRole('link', { name: 'Go to the homepage' }).click();
    await expect(page).toHaveURL(`${SITE}/`);
    await expect(page.locator('h1')).toHaveText([HEADING]);
  });
}
