// Redirects, statuses, security headers and bucket access.
import { expect, test } from '@playwright/test';
import { SITE, request } from './visitor.mjs';

const BUCKET = 'idrak360-website';

const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': 
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

for (const [from, to] of [
  ['http://www.idrak360.com/', 'https://www.idrak360.com/'],
  ['http://www.idrak360.com/any-path?a=1&b=2', 'https://www.idrak360.com/any-path?a=1&b=2'],
  ['http://idrak360.com/', 'https://idrak360.com/'],
  ['http://idrak360.com/any-path', 'https://idrak360.com/any-path'],
  ['https://idrak360.com/', 'https://www.idrak360.com/'],
  ['https://idrak360.com/any-path', 'https://www.idrak360.com/any-path'],
  ['https://idrak360.com/any/path/?a=1&b=2', 'https://www.idrak360.com/any/path/?a=1&b=2'],
]) {
  test(`${from} permanently redirects to ${to}`, async () => {
    const { status, headers } = await request(from);
    expect([status, headers.location]).toEqual([301, to]);
  });
}

const stylesheet = async () => {
  const { body } = await request(`${SITE}/`);
  const address = body.match(/<link\b[^>]*\bhref="?([^"\s>]+\.css)/)?.[1];
  expect(address, 'the homepage links to a stylesheet').toBeTruthy();
  return new URL(address, SITE).href;
};

for (const [name, status, type, find] of [
  ['the homepage', 200, 'text/html', () => `${SITE}/`],
  ['the 404 page', 404, 'text/html', () => `${SITE}/nothing-here`],
  ['a stylesheet', 200, 'text/css', stylesheet],
]) {
  test(`${name} has status ${status} and every security header`, async () => {
    const response = await request(await find());
    expect(response.status).toBe(status);
    expect(response.headers['content-type']).toContain(type);
    expect(response.headers).toMatchObject(SECURITY_HEADERS);
  });
}

for (const address of [
  `https://${BUCKET}.s3.us-east-1.amazonaws.com/index.html`,
  `https://s3.us-east-1.amazonaws.com/${BUCKET}/index.html`,
]) {
  test(`${address} is refused`, async () => {
    expect((await request(address)).status).toBe(403);
  });
}
