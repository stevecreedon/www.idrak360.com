import assert from 'node:assert/strict';
import test from 'node:test';
import { read, visibleText } from './site.mjs';

for (const [page, isCurrent] of [['index.html', true], ['404.html', false]]) {
  test(`${page} starts with one navigation bar, whose only link is Home`, () => {
    const html = read(page);
    const bars = [...html.matchAll(/<nav\b([^>]*)>(.*?)<\/nav>/gs)];
    assert.equal(bars.length, 1);
    const [bar, attributes, content] = bars[0];
    assert.match(attributes, /aria-label="?Main/);
    assert.equal(visibleText(content), 'Home');

    const links = [...content.matchAll(/<a\b([^>]*)>/g)].map((link) => link[1]);
    assert.equal(links.length, 1);
    assert.match(links[0], /\bhref="?\/(?=["\s]|$)/);
    assert.equal(/aria-current="?page/.test(links[0]), isCurrent);

    assert.equal(visibleText(html.slice(html.indexOf('<body'), html.indexOf(bar))), '', 'nothing is above the bar');
  });
}
