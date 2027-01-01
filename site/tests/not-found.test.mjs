import assert from 'node:assert/strict';
import test from 'node:test';
import { isGoogleFonts, loadedFiles, read, textOf, visibleText } from './site.mjs';

const html = read('404.html');
const main = html.slice(html.indexOf('</nav>'), html.indexOf('<footer'));

test('the page says that the page was not found', () => {
  assert.deepEqual(textOf(html, 'h1'), ['Page not found']);
  assert.match(textOf(html, 'title')[0], /not found.*Idrak360/i);
});

test('the only link between the navigation bar and the footer goes to the homepage', () => {
  assert.deepEqual([...main.matchAll(/<a\b[^>]*\bhref="?([^"\s>]+)/g)].map((m) => m[1]), ['/']);
  assert.deepEqual(textOf(main, 'a'), ['Go to the homepage']);
});

test("the theme's list of recent pages is gone", () => {
  assert.equal(visibleText(main), 'Page not found Sorry, there is no page at this address. Go to the homepage');
});

test('the footer has the Hugo Blox credit', () => {
  assert.match(visibleText(html.slice(html.indexOf('<footer'))), /Made with Hugo Blox/);
});

test('files load from any folder depth', () => {
  const loaded = loadedFiles(html).filter((address) => !isGoogleFonts(address));
  assert.ok(loaded.length > 0);
  for (const address of loaded) assert.match(address, /^(\/(?!\/)|https:\/\/www\.idrak360\.com\/)/);
});
