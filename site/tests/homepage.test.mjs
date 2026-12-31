import assert from 'node:assert/strict';
import test from 'node:test';
import { SITE, files, loadedFiles, read, textOf, visibleText } from './site.mjs';

const html = read('index.html');
const footerStart = html.indexOf('<footer');

test('the title and the only h1 read "Idrak360", without JavaScript', () => {
  assert.deepEqual(textOf(html, 'title'), ['Idrak360']);
  assert.deepEqual(textOf(html, 'h1'), ['Idrak360']);
});

test('the heading is the only thing above the footer', () => {
  assert.notEqual(footerStart, -1);
  assert.equal(visibleText(html.slice(html.indexOf('<body'), footerStart)), 'Idrak360');
});

test('the footer has the Hugo Blox credit', () => {
  const footer = html.slice(footerStart, html.indexOf('</footer>'));
  assert.match(visibleText(footer), /Made with Hugo Blox/);
  assert.match(footer, /href="?https:\/\/hugoblox\.com/);
});

test('the content is not offered under a Creative Commons licence', () => {
  for (const page of ['index.html', '404.html']) assert.doesNotMatch(read(page), /creativecommons/i, page);
});

test('there is no menu bar, search or theme switch', () => {
  const body = html.slice(html.indexOf('<body')).replace(/<(script|style)\b.*?<\/\1>/gs, '');
  assert.doesNotMatch(body, /<nav\b|<header\b|navbar|<input\b|search|theme-toggle|theme-dropdown/i);
});

test('no placeholder text from the theme is left', () => {
  for (const name of files.filter((file) => /\.(html|xml|txt|json)$/.test(file))) {
    assert.doesNotMatch(read(name), /HugoBlox Starter|Your Name|example\.com|Get started by|Welcome/i, name);
  }
});

test('only the homepage and the not-found page are built', () => {
  assert.deepEqual(files.filter((file) => file.endsWith('.html')), ['404.html', 'index.html']);
});

test('every file the pages load is on this site and was built', () => {
  for (const page of ['index.html', '404.html']) {
    const loaded = loadedFiles(read(page));
    assert.ok(loaded.some((address) => address.endsWith('.css')), `${page} loads a stylesheet`);
    for (const address of loaded) {
      const url = new URL(address, SITE);
      assert.equal(url.origin, new URL(SITE).origin, address);
      assert.ok(files.includes(url.pathname.slice(1)), `${address} is missing from the build`);
    }
  }
  for (const name of files.filter((file) => file.endsWith('.css'))) {
    assert.doesNotMatch(read(name), /(url\(|@import)\s*["']?(https?:)?\/\//, name);
  }
});
