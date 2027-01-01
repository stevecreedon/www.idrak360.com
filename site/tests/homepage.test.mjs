import assert from 'node:assert/strict';
import test from 'node:test';
import { LEAD, STORY, STORY_BLOCKS, TURN, blocksIn, content, lettersOf, lettersOfMarkdown } from './content.mjs';
import { SITE, files, isGoogleFonts, loadedFiles, read, textOf, visibleText } from './site.mjs';

const html = read('index.html');
const footerStart = html.indexOf('<footer');

test('the title and the only h1 are there without JavaScript', () => {
  assert.deepEqual(textOf(html, 'title'), ['Idrak360 — An idea shaped by teaching experience']);
  assert.deepEqual(textOf(html, 'h1'), ['An idea shaped by teaching experience']);
});

test('the story is the only thing between the navigation bar and the footer, worded as in the content file', () => {
  assert.notEqual(footerStart, -1);
  const main = html.slice(html.indexOf('</nav>'), footerStart);
  const fixed = 'Technology that adapts to the educator, not the other way around. An idea shaped by teaching experience';
  assert.equal(lettersOf(visibleText(main)), lettersOf(fixed) + STORY);
  assert.equal(blocksIn(main), STORY_BLOCKS, 'paragraphs and lists are kept apart');
  for (const name of ['lead', 'turn', 'text']) assert.ok(lettersOf(content[name]), `${name} is not empty`);
  for (const sentence of [LEAD, TURN]) assert.doesNotMatch(sentence, /\*|__|`|\]\(/, 'lead and turn cannot use Markdown');
});

test('the photo is described, and its name changes with its content', () => {
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
  assert.equal(images.length, 1);
  assert.match(images[0], /alt="Illustrative portrait of an experienced teacher sitting at a classroom desk"/);
  assert.match(images[0], /src="?\/media\/teacher-at-desk\.[0-9a-f]{64}\.webp/);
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
    assert.doesNotMatch(body, /<header\b|navbar|<input\b|<button\b|search|theme-toggle|theme-dropdown/i, page);
  }
});

test('no placeholder text from the theme is left', () => {
  for (const name of files.filter((file) => /\.(html|xml|txt|json)$/.test(file))) {
    assert.doesNotMatch(read(name), /HugoBlox Starter|Your Name|example\.com|Get started by|Welcome/i, name);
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

test('the text under the heading can be edited freely', () => {
  // Markdown, and what Hugo makes of it.
  for (const [markdown, built] of [
    ["AI didn't **decide**.", '<p>AI didn&rsquo;t <strong>decide</strong>.</p>'],
    ['R&D; then caf&eacute;s', '<p>R&amp;D; then cafés</p>'],
    ['[test](/x)s  \nnext', '<p><a href="/x">test</a>s<br>next</p>'],
    ['- Tests\n- Exams\n\n***\n\n1. One', '<ul><li>Tests</li><li>Exams</li></ul><hr><ol><li>One</li></ol>'],
    ['a <!-- note --> b, since\n2026. We', '<p>a  b, since 2026. We</p>'],
    ['[test][1]\n\n[1]: https://example.org/x', '<p><a href="https://example.org/x">test</a></p>'],
    ['5 < 6 and 7 > 3', '<p>5 &lt; 6 and 7 &gt; 3</p>'],
  ]) {
    assert.equal(lettersOf(visibleText(built)), lettersOfMarkdown(markdown), markdown);
  }
  assert.notEqual(lettersOf('one two'), lettersOf('two one'));
});
