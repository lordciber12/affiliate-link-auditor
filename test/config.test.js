// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs, UsageError, loadSites, parseExpectedTags, USER_AGENT, VERSION } = require('../src/config.js');

test('bundled sites.json has exactly the 11 valid https *.polsia.io URLs', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sites.json'), 'utf8'));
  const entries = Object.entries(data);
  assert.equal(entries.length, 11);
  const names = entries.map(([n]) => n);
  assert.equal(new Set(names).size, 11);
  for (const [name, url] of entries) {
    assert.ok(name.length > 0);
    const u = new URL(url);
    assert.equal(u.protocol, 'https:', url);
    assert.match(u.hostname, /^[a-z0-9-]+\.polsia\.io$/, url);
  }
  assert.deepEqual(names, [
    'Fe Viva Store', 'Rosario y Gracia', 'Mística Arcana', 'Libros Cumbre', 'Relicario Coleccionables', 'Gentleman Gold',
    'Tech Diario', 'Byte Central', 'Móvil Zona', 'Vital Mente', 'Casa Éxito',
  ]);
  assert.equal(loadSites(parseArgs([])).length, 11);
});

test('defaults', () => {
  const o = parseArgs([]);
  assert.equal(o.maxPages, 25);
  assert.equal(o.concurrency, 4);
  assert.equal(o.timeout, 10000);
  assert.equal(o.delay, 150);
  assert.equal(o.lang, 'es');
  assert.equal(o.failOn, 'error');
  assert.equal(o.ignoreRobots, false);
});

test('parses flags, repeatable --url, --opt=value', () => {
  const o = parseArgs(['--url', 'https://a.test', '--url=http://b.test', '--max-pages', '3', '--lang=en', '--bom', '--expected-tag', 'amazon=x-20']);
  assert.deepEqual(o.urls, ['https://a.test', 'http://b.test']);
  assert.equal(o.maxPages, 3);
  assert.equal(o.lang, 'en');
  assert.equal(o.bom, true);
  assert.deepEqual(parseExpectedTags(o.expectedTag), { amazon: 'x-20' });
});

test('invalid usage throws UsageError', () => {
  for (const argv of [['--nope'], ['--max-pages'], ['--max-pages', '0'], ['--timeout', 'abc'], ['--lang', 'fr'], ['--fail-on', 'x'], ['--quiet=1']]) {
    assert.throws(() => parseArgs(argv), UsageError, argv.join(' '));
  }
  assert.throws(() => loadSites(parseArgs(['--url', 'ftp://x.test'])), UsageError);
  assert.throws(() => loadSites(parseArgs(['--url', 'javascript:alert(1)'])), UsageError);
  assert.throws(() => parseExpectedTags(['amazon']), UsageError);
});

test('user agent follows the documented format', () => {
  assert.equal(USER_AGENT, 'affiliate-link-auditor/' + VERSION + ' (+https://github.com/lordciber12/affiliate-link-auditor)');
});

test('package.json metadata', () => {
  const pkg = require('../package.json');
  assert.equal(pkg.name, 'affiliate-link-auditor');
  assert.equal(pkg.version, '1.0.0');
  assert.deepEqual(Object.keys(pkg.bin).sort(), ['affiliate-link-auditor', 'ala']);
  assert.equal(pkg.engines.node, '>=18');
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.private, false);
});
