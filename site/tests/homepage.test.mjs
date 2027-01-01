// The homepage's structure. Nothing here checks the wording in
// content/_index.md, so that it can be edited freely.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SITE, files, isGoogleFonts, loadedFiles, read, textOf, visibleText } from './site.mjs';

const html = read('index.html');
const footerStart = html.indexOf('<footer');

const main = html.slice(html.indexOf('</nav>'), footerStart);

test('there is a title and one main heading without JavaScript', () => {
  for (const tag of ['title', 'h1']) {
    const found = textOf(html, tag);
    assert.equal(found.length, 1, tag);
    assert.ok(found[0], `${tag} is not empty`);
  }
});

test('the story is the only block between the navigation bar and the footer', () => {
  assert.notEqual(footerStart, -1);
  assert.deepEqual([...main.matchAll(/<section\b[^>]*\bid="?([\w-]+)/g)].map((match) => match[1]), ['section-story']);
  assert.ok(textOf(main, 'figcaption')[0], 'the statement is not empty');
  assert.equal(visibleText(main.replace(/<section\b.*<\/section>/s, '')), '', 'nothing is beside the story');
  const [lead, turn] = textOf(main, 'p');
  assert.ok(lead && turn, 'the two opening sentences are not empty');
  const text = main.slice(main.indexOf('</p>', main.indexOf('story-turn')));
  assert.ok(visibleText(text), 'there is text after the two opening sentences');
});

test('the photo is described, and its name changes with its content', () => {
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
  assert.equal(images.length, 1);
  assert.match(images[0], /\balt=("[^"]+"|'[^']+'|[^\s"'>]+)/);
  assert.match(images[0], /src="?\/media\/[\w-]+\.[0-9a-f]{64}\.webp/);
});

test('the footer has the Hugo Blox credit', () => {
  const footer = html.slice(footerStart, html.indexOf('</footer>'));
  assert.match(visibleText(footer), /Made with Hugo Blox/);
  assert.match(footer, /href="?https:\/\/hugoblox\.com/);
});

test('the content is not offered under a Creative Commons licence', () => {
  for (const page of ['index.html', '404.html']) assert.doesNotMatch(read(page), /creativecommons/i, page);
});

test("there is no search, theme switch, menu button or other part of the theme's own bar", () => {
  for (const page of ['index.html', '404.html']) {
    const body = read(page).replace(/^.*?(?=<body)/s, '').replace(/<(script|style)\b.*?<\/\1>/gs, '');
    // Addresses, and the ids of subheadings, come from the wording.
    const tags = body.match(/<[^>]+>/g).filter((tag) => !/^<(img|h\d)\b/.test(tag));
    const theme = tags.join('').replace(/\bhref=("[^"]*"|'[^']*'|[^\s>]+)/g, '');
    assert.doesNotMatch(theme, /<header\b|navbar|<input\b|<button\b|search|theme-toggle|theme-dropdown/i, page);
  }
});

test("the theme's placeholder name is gone", () => {
  for (const name of files.filter((file) => /\.(html|xml|txt|json)$/.test(file))) {
    assert.doesNotMatch(read(name), /HugoBlox Starter/i, name);
  }
});

test('only the homepage and the not-found page are built', () => {
  assert.deepEqual(files.filter((file) => file.endsWith('.html')), ['404.html', 'index.html']);
});

test('every file the pages load was built, apart from Google Fonts', () => {
  for (const page of ['index.html', '404.html']) {
    const loaded = loadedFiles(read(page)).filter((address) => !isGoogleFonts(address));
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
