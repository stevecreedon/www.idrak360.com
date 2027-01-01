const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// CloudFront runs router.js as a plain script, so it exports nothing.
const source = fs.readFileSync(path.join(__dirname, 'router.js'), 'utf8');
const handler = new Function(`${source}; return handler;`)();

function send(host, uri, query) {
  const headers = host === undefined ? {} : { host: { value: host } };
  const request = { method: 'GET', uri, headers, querystring: {}, rawQueryString: () => query };
  return handler({ version: '1.0', request });
}

const redirects = [
  ['the bare domain', 'idrak360.com', '/', undefined, '/'],
  ['a path', 'idrak360.com', '/any-path', undefined, '/any-path'],
  ['a deep path, without adding index.html', 'idrak360.com', '/a/b/', undefined, '/a/b/'],
  ['a query string', 'idrak360.com', '/a', 'x=1&y=2', '/a?x=1&y=2'],
  ['repeated and valueless parameters', 'idrak360.com', '/a', 'x=1&x=2&flag&e=', '/a?x=1&x=2&flag&e='],
  ['encoded characters', 'idrak360.com', '/a%20b', 'q=%26%3D', '/a%20b?q=%26%3D'],
  ['an empty query string', 'idrak360.com', '/a', '', '/a?'],
  ['the CloudFront address', 'd111111abcdef8.cloudfront.net', '/a', undefined, '/a'],
  ['a missing host', undefined, '/a', undefined, '/a'],
  ['a path starting with //, staying on this site', 'idrak360.com', '//evil.example/a', undefined, '//evil.example/a'],
  ['a host that only starts with ours', 'www.idrak360.com.evil.example', '/a', undefined, '/a'],
];
for (const [name, host, uri, query, target] of redirects) {
  test(`redirects ${name}`, () => {
    const response = send(host, uri, query);
    assert.equal(response.statusCode, 301);
    assert.equal(response.headers.location.value, `https://www.idrak360.com${target}`);
    assert.equal(new URL(response.headers.location.value).host, 'www.idrak360.com');
  });
}

const pages = [
  ['/', '/index.html'],
  ['/folder/', '/folder/index.html'],
  ['/folder', '/folder/index.html'],
  ['/a.b/folder', '/a.b/folder/index.html'],
  ['/file.css', '/file.css'],
  ['/folder/index.html', '/folder/index.html'],
  ['//evil.example/', '//evil.example/index.html'],
];
for (const [uri, target] of pages) {
  test(`on www, serves ${target} for ${uri}`, () => {
    const result = send('www.idrak360.com', uri, 'x=1');
    assert.equal(result.statusCode, undefined);
    assert.equal(result.uri, target);
  });
}

test('the host name is matched in any letter case', () => {
  assert.equal(send('WWW.Idrak360.com', '/').uri, '/index.html');
});
