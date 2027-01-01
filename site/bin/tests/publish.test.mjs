// Runs publish.sh and install-hugo.sh in a temporary copy of site/bin, with
// stand-ins for every tool that builds, downloads or talks to AWS.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = dirname(dirname(fileURLToPath(import.meta.url)));
const hash = 'a'.repeat(64);
const site = [`css/_entry.${hash}.css`, `js/a.min.${hash}.js`, 'media/icon_hu_0123456789abcdef.png',
  'media/sharing.jpg', 'index.html', '404.html', 'robots.txt', 'sitemap.xml'];
const PINNED = 'hugo v0.162.1+extended+withdeploy darwin/arm64 BuildDate=x VendorInfo=Homebrew';

const stubs = {
  hugo: 'echo "$HUGO_SAYS"',
  go: ':',
  terraform: 'echo "terraform $*" >>"$LOG"; [[ -n "${TF_SAYS:-}" ]] || exit 1; printf "%s" "$TF_SAYS"',
  sleep: 'echo "sleep $*" >>"$LOG"',
  curl: 'while (($#)); do [[ $1 != --output ]] || echo tampered >"$2"; shift; done',
  npm: `echo "npm $*" >>"$LOG"
[[ "$*" != "\${NPM_FAILS:-none}" ]] || { echo "npm problem"; exit 1; }
[[ "$1" != run ]] || for f in ${site.join(' ')}; do mkdir -p "public/$(dirname "$f")"; echo x >"public/$f"; done`,
  aws: `line="aws $*"
if [[ "$1 $2" == "s3 cp" ]]; then line="$line FILES $(cd "$3" && find . -type f | sort | tr '\\n' ' ')"; fi
echo "$line" >>"$LOG"
[[ -z "\${AWS_FAILS:-}" || "$line" != *"$AWS_FAILS"* ]] || { echo "aws problem" >&2; exit 1; }
[[ "$2" != get-bucket-tagging ]] || echo "\${TAG-www.idrak360.com}"
[[ "$2" != list-objects-v2 ]] || echo "\${KEYS:-null}"`,
};

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'publish-'));
  t.after(() => rmSync(root, { recursive: true }));
  mkdirSync(join(root, 'path'));
  cpSync(bin, join(root, 'site/bin'), { recursive: true });
  for (const [name, body] of Object.entries(stubs)) {
    writeFileSync(join(root, 'path', name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(join(root, 'path', name), 0o755);
  }
  symlinkSync(process.execPath, join(root, 'path/node'));
  return {
    root,
    run(script, env = {}) {
      const log = join(root, 'log');
      writeFileSync(log, '');
      const result = spawnSync(join(root, 'site/bin', script), {
        encoding: 'utf8',
        env: { PATH: `${root}/path:/usr/bin:/bin:/usr/sbin:/sbin`, HOME: root, TMPDIR: tmpdir(), LOG: log, HUGO_SAYS: PINNED, SITE_BUCKET: 'test-bucket', ...env },
      });
      const calls = readFileSync(log, 'utf8').trim().split('\n').filter(Boolean);
      return { status: result.status, output: result.stdout + result.stderr, calls, aws: calls.filter((call) => call.startsWith('aws ')) };
    },
  };
}

const uploads = (result) => result.aws.filter((call) => call.startsWith('aws s3 cp'));
const uploaded = (result) => uploads(result).flatMap((call) => call.split(' FILES ')[1].trim().split(' ')).map((f) => f.slice(2)).sort();

test('uploads every file, pages last, each with its cache time', (t) => {
  const result = workspace(t).run('publish.sh');
  assert.equal(result.status, 0, result.output);
  assert.equal(uploads(result).length, 3);
  const [first, second, third] = uploads(result);
  assert.match(first, /max-age=31536000, immutable/);
  assert.match(first, /s3:\/\/test-bucket\/ /);
  assert.deepEqual(first.split(' FILES ')[1].trim().split(' ').length, 3);
  assert.match(second, /max-age=0, s-maxage=60, must-revalidate/);
  assert.match(second, / FILES \.\/media\/sharing\.jpg \.\/robots\.txt \.\/sitemap\.xml $/);
  assert.match(third, /max-age=0, s-maxage=60, must-revalidate/);
  assert.match(third, / FILES \.\/404\.html \.\/index\.html $/);
  assert.deepEqual(uploaded(result), [...site].sort());
  assert.match(result.output, /publish: done/);
});

test('removes only files no longer in the site, after the page cache has expired', (t) => {
  const result = workspace(t).run('publish.sh', { KEYS: JSON.stringify([...site, 'old page.html', 'css/old.css']) });
  assert.equal(result.status, 0, result.output);
  const last = result.calls.slice(-3);
  assert.equal(last[0], 'sleep 60');
  assert.match(last[1], /delete-object --bucket test-bucket --key old page\.html$/);
  assert.match(last[2], /delete-object --bucket test-bucket --key css\/old\.css$/);
});

test('does not wait or remove anything when no file is old', (t) => {
  const result = workspace(t).run('publish.sh', { KEYS: JSON.stringify(site) });
  assert.equal(result.status, 0, result.output);
  assert.ok(!result.calls.some((call) => /sleep|delete/.test(call)));
});

const beforeUpload = [
  ['another Hugo version', { HUGO_SAYS: PINNED.replace('0.162.1', '0.163.0') }, /needs Hugo 0\.162\.1 extended[^]*found: hugo v0\.163\.0[^]*install-hugo\.sh/, 'Check the tools'],
  ['a longer version number', { HUGO_SAYS: PINNED.replace('0.162.1', '0.162.10') }, /needs Hugo 0\.162\.1/, 'Check the tools'],
  ['the standard Hugo edition', { HUGO_SAYS: 'hugo v0.162.1-abc darwin/arm64' }, /needs Hugo 0\.162\.1 extended/, 'Check the tools'],
  ['no bucket name', { SITE_BUCKET: '' }, /cannot read the bucket name/, 'Find the site bucket'],
  ['a Terraform warning in place of a bucket name', { SITE_BUCKET: '', TF_SAYS: 'Warning: No outputs found' }, /is not a bucket name/, 'Find the site bucket'],
  ['a bucket without the site tag', { TAG: 'None' }, /it is not the site bucket/, 'Find the site bucket'],
  ['a bucket whose tags cannot be read', { AWS_FAILS: 'get-bucket-tagging' }, /may not be the site bucket/, 'Find the site bucket'],
  ['packages that do not install', { NPM_FAILS: 'ci --ignore-scripts --no-audit --no-fund' }, /npm problem/, 'Build and test the site'],
  ['a failed build or output check', { NPM_FAILS: 'run check' }, /npm problem/, 'Build and test the site'],
];
for (const [name, env, message, step] of beforeUpload) {
  test(`stops before any upload on ${name}`, (t) => {
    const result = workspace(t).run('publish.sh', env);
    assert.notEqual(result.status, 0);
    assert.match(result.output, message);
    assert.match(result.output, new RegExp(`FAILED at step: ${step}`));
    assert.deepEqual(result.aws.filter((call) => !call.includes('get-bucket-tagging')), []);
  });
}

for (const [step, failing, count] of [['Upload scripts, styles and images', 'immutable', 1], ['Upload files that keep their name', 'sharing.jpg', 2], ['Upload pages', 'index.html', 3]]) {
  test(`a failure at "${step}" removes nothing, and a rerun uploads every file`, (t) => {
    const place = workspace(t);
    const KEYS = JSON.stringify([...site, 'old.html']);
    const failed = place.run('publish.sh', { AWS_FAILS: failing, KEYS });
    assert.notEqual(failed.status, 0);
    assert.match(failed.output, new RegExp(`FAILED at step: ${step}`));
    assert.equal(uploads(failed).length, count);
    assert.ok(!failed.aws.some((call) => /list-objects|delete/.test(call)));
    const rerun = place.run('publish.sh', { KEYS });
    assert.equal(rerun.status, 0, rerun.output);
    assert.deepEqual(uploaded(rerun), [...site].sort());
  });
}

test('a failed listing or removal is reported', (t) => {
  const place = workspace(t);
  for (const failing of ['list-objects-v2', 'delete-object']) {
    const result = place.run('publish.sh', { AWS_FAILS: failing, KEYS: '["old.html"]' });
    assert.notEqual(result.status, 0);
    assert.match(result.output, /FAILED at step: Remove files/);
  }
});

test('reads the bucket name from Terraform when SITE_BUCKET is not set', (t) => {
  const result = workspace(t).run('publish.sh', { SITE_BUCKET: '', TF_SAYS: 'from-terraform' });
  assert.equal(result.status, 0, result.output);
  assert.match(uploads(result)[0], /s3:\/\/from-terraform\//);
});

test('prefers the Hugo that install-hugo.sh installed', (t) => {
  const place = workspace(t);
  const dir = join(place.root, 'site/.tools/hugo-0.162.1');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'hugo'), `#!/bin/sh\necho 'hugo v0.162.1-bba860e+extended darwin/arm64'\n`, { mode: 0o755 });
  const result = place.run('publish.sh', { HUGO_SAYS: PINNED.replace('0.162.1', '0.170.0') });
  assert.equal(result.status, 0, result.output);
});

test('previews and builds refuse another Hugo version too', (t) => {
  const result = workspace(t).run('hugo', { HUGO_SAYS: PINNED.replace('0.162.1', '0.170.0') });
  assert.notEqual(result.status, 0);
  assert.match(result.output, /needs Hugo 0\.162\.1 extended/);
  const { scripts } = JSON.parse(readFileSync(join(bin, '../package.json'), 'utf8'));
  for (const name of ['dev', 'build']) assert.match(scripts[name], /(^|&& )bin\/hugo /);
});

test('install-hugo.sh refuses a download with the wrong checksum', (t) => {
  const place = workspace(t);
  const result = place.run('install-hugo.sh');
  assert.notEqual(result.status, 0);
  assert.match(result.output, /does not match its published checksum/);
  assert.ok(!existsSync(join(place.root, 'site/.tools')));
});
