// Runs check-speed.sh with a stand-in for Lighthouse.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(dirname(fileURLToPath(import.meta.url))), 'check-speed.sh');

/** Each result is a score from 0 to 1, null for a page that did not load, or 'crash'. */
function check(t, results, env = {}) {
  const root = mkdtempSync(join(tmpdir(), 'speed-'));
  t.after(() => rmSync(root, { recursive: true }));
  const executable = (name, body) => {
    writeFileSync(join(root, name), body);
    chmodSync(join(root, name), 0o755);
  };
  executable('chrome', '#!/bin/sh\n');
  executable('npx', `#!${process.execPath}
const { appendFileSync, readFileSync, writeFileSync } = require('node:fs');
appendFileSync(process.env.LOG, process.argv.slice(2).join(' ') + ' BEFORE ' + process.env.npm_config_before + '\\n');
const run = readFileSync(process.env.LOG, 'utf8').trim().split('\\n').length;
const score = JSON.parse(process.env.RESULTS)[run - 1];
if (score === 'crash') { console.error('chrome crashed'); process.exit(1); }
const out = process.argv.find((a) => a.startsWith('--output-path=')).slice('--output-path='.length);
writeFileSync(out, JSON.stringify({ categories: { performance: { score } }, ...(score === null && { runtimeError: { message: 'page did not load' } }) }));
`);
  symlinkSync(process.execPath, join(root, 'node'));
  writeFileSync(join(root, 'log'), '');
  const temp = mkdtempSync(join(root, 'tmp-'));
  const result = spawnSync(script, {
    encoding: 'utf8',
    env: { PATH: `${root}:/usr/bin:/bin`, TMPDIR: temp, LOG: join(root, 'log'), RESULTS: JSON.stringify(results), CHROME_PATH: join(root, 'chrome'), ...env },
  });
  const calls = readFileSync(join(root, 'log'), 'utf8').trim().split('\n').filter(Boolean);
  return { status: result.status, output: result.stdout + result.stderr, calls, left: readdirSync(temp) };
}

test('runs the mobile test of the live homepage three times and prints every score', (t) => {
  const { status, output, calls, left } = check(t, [0.97, 0.91, 0.94]);
  assert.equal(status, 0, output);
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.match(call, /^--yes lighthouse@\d+\.\d+\.\d+ https:\/\/www\.idrak360\.com\/ /);
    assert.match(call, /--only-categories=performance --form-factor=mobile/);
    assert.match(call, / BEFORE \d{4}-\d\d-\d\d$/, 'newer packages are refused');
  }
  assert.match(output, /run 1: 97\nrun 2: 91\nrun 3: 94\nmiddle score: 94 /);
  assert.deepEqual(left, [], 'temporary files are removed');
});

test('uses the middle score, not the average or the order of the runs', (t) => {
  const slowOnce = check(t, [0.2, 0.9, 1]);
  assert.equal(slowOnce.status, 0, slowOnce.output);
  assert.match(slowOnce.output, /middle score: 90 /);

  const fastOnce = check(t, [1, 0.89, 0.89]);
  assert.equal(fastOnce.status, 1);
  assert.match(fastOnce.output, /middle score: 89 [^]*too slow/);
});

test('sorts scores as numbers', (t) => {
  const { status, output } = check(t, [1, 0.95, 0.09]);
  assert.equal(status, 0, output);
  assert.match(output, /middle score: 95 /);
});

test('fails when a run crashes or the page does not load', (t) => {
  const crashed = check(t, [0.95, 'crash', 0.95]);
  assert.equal(crashed.status, 1);
  assert.match(crashed.output, /chrome crashed[^]*run 2 failed/);

  const unloaded = check(t, [0.95, 0.95, null]);
  assert.equal(unloaded.status, 1);
  assert.match(unloaded.output, /page did not load[^]*run 3 gave no score/);
});

test('says so when Google Chrome is missing', (t) => {
  const { status, output, calls } = check(t, [1, 1, 1], { CHROME_PATH: '/no/chrome' });
  assert.equal(status, 1);
  assert.match(output, /Google Chrome is not at '\/no\/chrome'/);
  assert.deepEqual(calls, []);
});
