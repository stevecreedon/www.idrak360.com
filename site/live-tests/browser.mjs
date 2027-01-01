// Steps that the browser tests share.
import { expect } from '@playwright/test';
import { SITE } from './visitor.mjs';

/** The homepage's photo, whatever its description says. */
export const photoOn = (page) => page.locator('.story-visual img');

const ALLOWED = [`${SITE}/`, 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];

/** Opens a page, and checks that it loads cleanly and only from allowed addresses. */
export const open = async (page, path, status) => {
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

export const expectStyled = async (page) => {
  const size = (locator) => locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const family = await page.locator('body').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(family).toMatch(/source sans 3/i);
  const loaded = await page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').length);
  expect(loaded, 'fonts loaded from Google Fonts').toBeGreaterThan(0);
  expect(await size(page.locator('h1'))).toBeGreaterThan(await size(page.locator('body')));
};

export const expectFooter = async (page) => {
  await expect(page.locator('footer')).toContainText('Made with Hugo Blox');
  await expect(page.locator('footer a[href^="https://hugoblox.com"]').first()).toBeVisible();
};

export const expectHomepage = async (page) => {
  await expect(page).toHaveURL(`${SITE}/`);
  await expect(page.locator('.story h1')).toBeVisible();
};

export const expectPhoto = async (page) => {
  await expect(photoOn(page)).toBeVisible();
  await expect(photoOn(page)).toHaveAttribute('alt', /\S/);
  expect(await photoOn(page).evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
};
