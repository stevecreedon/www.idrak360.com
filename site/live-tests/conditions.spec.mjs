// The homepage on different screens, for different visitors, and when something
// it uses is missing.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { STORY, lettersOf } from '../tests/content.mjs';
import { HEADING, PHOTO, STATEMENT, open } from './browser.mjs';
import { SITE } from './visitor.mjs';

const parts = (page) => ({
  bar: page.getByRole('navigation'),
  photo: page.getByRole('img', { name: PHOTO, exact: true }),
  statement: page.getByText(STATEMENT, { exact: true }),
  heading: page.getByRole('heading', { level: 1, name: HEADING }),
  story: page.locator('.story-content'),
  text: page.locator('.story-content > :not(h1)'),
});

const expectReadable = async (page) => {
  const { statement, heading, story, text } = parts(page);
  await expect(statement).toBeVisible();
  await expect(heading).toBeVisible();
  for (const paragraph of await text.all()) await expect(paragraph).toBeVisible();
  expect(await text.count()).toBeGreaterThan(0);
  expect(lettersOf(await story.textContent())).toBe(lettersOf(HEADING) + STORY);
};

const expectPhoto = async (page) => {
  const { photo } = parts(page);
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
};

test('at 1280 pixels the photo and the text are side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, '/', 200);
  const { photo, heading } = parts(page);
  const [left, right] = [await photo.boundingBox(), await heading.boundingBox()];
  expect(right.x).toBeGreaterThan(left.x + left.width);
  expect(right.y).toBeLessThan(left.y + left.height);
});

test('at 390 pixels everything is in one column, in order, with no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, '/', 200);
  const { bar, photo, statement, heading, text } = parts(page);
  let end = 0;
  for (const part of [bar, photo, statement, heading, ...(await text.all())]) {
    const box = await part.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(end);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    end = box.y + box.height;
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('dark mode looks the same', async ({ browser }) => {
  const looks = [];
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({ colorScheme });
    await open(page, '/', 200);
    expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(colorScheme === 'dark');
    looks.push(await page.screenshot({ fullPage: true }));
    await page.close();
  }
  expect(looks[0].equals(looks[1]), 'the two screenshots are identical').toBe(true);
});

test.describe('with JavaScript off', () => {
  test.use({ javaScriptEnabled: false });
  test('all the text and the photo are there', async ({ page }) => {
    await page.goto('/');
    await expectReadable(page);
    await expectPhoto(page);
  });
});

test('with Google Fonts blocked, all the text is there in a substitute font', async ({ page }) => {
  const blocked = [];
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => {
    blocked.push(route.request().url());
    return route.abort();
  });
  await page.goto('/');
  expect(blocked.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.fonts.size)).toBe(0);
  await expectReadable(page);
});

for (const [name, path, status] of [['the homepage', '/', 200], ['the 404 page', '/nothing-here', 404]]) {
  test(`${name} has no WCAG 2.2 AA failures and sets no cookies`, async ({ page, context }) => {
    await open(page, path, status);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' ')}`)).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });
}

test('sharing the address shows the photo, the title and the statement', async ({ page }) => {
  await open(page, '/', 200);
  const tag = (name) => page.locator(`meta[property="${name}"]`).getAttribute('content');
  expect(await tag('og:title')).toBe(`Idrak360 — ${HEADING}`);
  expect(await tag('og:description')).toBe(STATEMENT);
  expect(await tag('twitter:card')).toBe('summary_large_image');
  const picture = new URL(await tag('og:image'));
  expect(picture.href).toBe('https://www.idrak360.com/media/sharing.jpg');
  const response = await page.goto(SITE + picture.pathname);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/jpeg');
});
