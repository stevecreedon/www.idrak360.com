// What a visitor sees in a browser. An invalid certificate fails every test.
import { expect, test } from '@playwright/test';
import { SITE } from './visitor.mjs';

const HEADING = 'An idea shaped by teaching experience';
const ALLOWED = [`${SITE}/`, 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];

/** Opens a page, and checks that it loads cleanly and only from allowed addresses. */
const open = async (page, path, status) => {
  const requests = [];
  const problems = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => problems.push(`script error: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`not loaded: ${request.url()}`));
  page.on('console', (message) => {
    // The browser logs the 404 status of the page itself, which is expected.
    const isPageStatus = status === 404 && message.location().url === SITE + path;
    if (message.type() === 'error' && !isPageStatus) problems.push(`console: ${message.text()}`);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`Content-Security-Policy blocked ${event.blockedURI} (${event.violatedDirective})`);
    });
  });

  const response = await page.goto(path, { waitUntil: 'networkidle' });
  expect(response.status()).toBe(status);
  expect(problems).toEqual([]);
  expect(requests.filter((url) => /^https?:/.test(url) && !ALLOWED.some((allowed) => url.startsWith(allowed)))).toEqual([]);
};

const expectStyled = async (page) => {
  const size = (locator) => locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const family = await page.locator('body').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(family).toMatch(/source sans 3/i);
  const loaded = await page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').length);
  expect(loaded, 'fonts loaded from Google Fonts').toBeGreaterThan(0);
  expect(await size(page.locator('h1'))).toBeGreaterThan(await size(page.locator('body')));
};

const expectFooter = async (page) => {
  await expect(page.locator('footer')).toContainText('Made with Hugo Blox');
  await expect(page.locator('footer a[href^="https://hugoblox.com"]').first()).toBeVisible();
};

test('the homepage shows only the story and the footer', async ({ page }) => {
  await open(page, '/', 200);
  await expect(page).toHaveTitle(`Idrak360 — ${HEADING}`);
  await expect(page.locator('h1')).toHaveText([HEADING]);
  await expect(page.locator('h1')).toBeVisible();
  const photo = page.getByRole('img', { name: 'experienced teacher' });
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  await expectFooter(page);
  await expectStyled(page);

  const aboveFooter = await page.evaluate(() => {
    const range = document.createRange();
    range.setStart(document.body, 0);
    range.setEndBefore(document.querySelector('footer'));
    const copy = range.cloneContents();
    copy.querySelectorAll('script, style, template').forEach((element) => element.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  });
  expect(aboveFooter).toMatch(/^Technology that adapts .* without unnecessary technical complexity\.$/);
  await expect(page.locator('nav, header, input, button:visible')).toHaveCount(0);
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
