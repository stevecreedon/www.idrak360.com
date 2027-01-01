// What messaging apps show when someone shares the homepage's address.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SITE, files, read } from './site.mjs';

const html = read('index.html');
const tag = (name) => {
  const tags = [...html.matchAll(/<meta\b([^>]*)>/g)].map((match) => match[1]);
  const found = tags.filter((attributes) => new RegExp(`\\bproperty="?${name}(?=["\\s]|$)`).test(attributes));
  assert.equal(found.length, 1, `one ${name} tag`);
  const content = found[0].match(/\bcontent=(?:"([^"]*)"|(\S+))/);
  return content[1] ?? content[2];
};

/** Width and height, from the JPEG's frame header. */
const jpegSize = (data) => {
  assert.equal(data.readUInt16BE(0), 0xffd8, 'the picture is a JPEG');
  for (let at = 2; at < data.length; at += 2 + data.readUInt16BE(at + 2)) {
    const marker = data.readUInt16BE(at);
    if (marker >= 0xffc0 && marker <= 0xffc2) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
  }
  return assert.fail('the JPEG has no size');
};

test('the preview has the page title and the statement', () => {
  assert.equal(tag('og:title'), 'Idrak360 — An idea shaped by teaching experience');
  assert.equal(tag('og:description'), 'Technology that adapts to the educator, not the other way around.');
  assert.equal(tag('og:url'), SITE);
});

test('the preview is a large one, with the sharing picture at its full address', () => {
  assert.equal(tag('twitter:card'), 'summary_large_image');
  for (const name of ['og:image', 'twitter:image']) assert.equal(tag(name), `${SITE}media/sharing.jpg`);
  assert.ok(files.includes('media/sharing.jpg'));
});

test('the picture suits messaging apps: wide, and not too large', () => {
  const data = readFileSync(new URL('../public/media/sharing.jpg', import.meta.url));
  const [width, height] = jpegSize(data);
  assert.ok(width >= 1184, `${width} pixels wide`);
  assert.ok(Math.abs(width / height - 1.91) < 0.02, `${width} x ${height}`);
  assert.ok(data.length < 300_000, `${data.length} bytes`);
});
