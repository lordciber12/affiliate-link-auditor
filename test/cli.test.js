// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createFakeWeb, runCli } = require('./helpers/fake-web.js');
const { COPYRIGHT } = require('../src/config.js');
const { findingMessage, FINDING_MESSAGES, t } = require('../src/i18n.js');

const BIN = path.join(__dirname, '..', 'bin', 'affiliate-link-auditor.js');
const spawn = (args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [BIN, ...args], { timeout: 30000 }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout, stderr });
    });
  });

const HEADER = '© 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.';

test('copyright constant matches the required notice', () => {
  assert.equal(COPYRIGHT, HEADER);
});

test('--version prints version and copyright (binary)', async () => {
  const r = await spawn(['--version']);
  assert.equal(r.code, 0);
  assert.ok(r.stdout.startsWith('affiliate-link-auditor 1.0.0\n'));
  assert.ok(r.stdout.includes(HEADER));
});

test('--help is bilingual and carries the copyright (binary)', async () => {
  const r = await spawn(['--help']);
  assert.equal(r.code, 0);
  assert.ok(r.stdout.includes(HEADER));
  assert.match(r.stdout, /ESPAÑOL/);
  assert.match(r.stdout, /ENGLISH/);
  const flags = ['--sites', '--url', '--max-pages', '--concurrency', '--timeout', '--delay', '--ignore-robots', '--expected-tag', '--lang', '--csv', '--bom', '--json', '--quiet', '--no-color', '--fail-on', '--dry-run'];
  for (const flag of flags) assert.ok(r.stdout.includes(flag), flag);
});

test('usage errors exit with 2 (binary), localized', async () => {
  const r = await spawn(['--definitely-not-an-option']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /Opción desconocida/);
  const en = await spawn(['--lang', 'en', '--max-pages', 'zero']);
  assert.equal(en.code, 2);
  assert.match(en.stderr, /Usage error/);
});

test('exit code 2 for unreadable or malformed config', async () => {
  assert.equal((await runCli(['--sites', '/nonexistent/sites.json'])).code, 2);
  assert.equal((await runCli(['--url', 'ftp://x.test'])).code, 2);
  assert.equal((await runCli(['--rules', '/nonexistent/rules.json', '--dry-run'])).code, 2);
  const e = await runCli(['--lang', 'en', '--sites', '/nonexistent/sites.json']);
  assert.match(e.err, /Could not read/);
});

test('--dry-run performs zero network requests and writes no files', async () => {
  const web = await createFakeWeb();
  try {
    const csv = path.join(web.tmp, 'dry.csv');
    const r = await runCli(['--sites', web.sitesFile, '--url', web.clean.base + '/', '--dry-run', '--csv', csv, '--lang', 'en']);
    assert.equal(r.code, 0);
    assert.equal(web.totalRequests(), 0);
    assert.match(r.out, /no network requests/);
    assert.match(r.out, /Alpha Site/);
    assert.equal(fs.existsSync(csv), false);
    const bundled = await runCli(['--dry-run']);
    assert.equal(bundled.code, 0);
    assert.match(bundled.out, /polsia\.io/);
    assert.equal(web.totalRequests(), 0);
  } finally {
    await web.close();
  }
});

test('i18n: es is the default and en is selectable', async () => {
  const web = await createFakeWeb();
  try {
    const args = ['--url', web.warn.base + '/', '--timeout', '400', '--delay', '0'];
    const es = await runCli(args);
    const en = await runCli([...args, '--lang', 'en']);
    assert.match(es.out, /Auditoría de enlaces de afiliado/);
    assert.match(es.out, /Enlace vacío/);
    assert.match(en.out, /Affiliate link audit/);
    assert.match(en.out, /Empty link/);
    assert.doesNotMatch(en.out, /Enlace vacío/);
  } finally {
    await web.close();
  }
});

test('i18n: every finding type has distinct es and en messages', () => {
  const p = { status: 404, error: 'X', param: 'tag', program: 'amazon', value: 'v', expected: 'e', from: 'A', to: 'B', reason: 'r' };
  for (const type of Object.keys(FINDING_MESSAGES)) {
    assert.ok(findingMessage(type, 'es', p).length > 5, type);
    assert.ok(findingMessage(type, 'en', p).length > 5, type);
    assert.notEqual(findingMessage(type, 'es', p), findingMessage(type, 'en', p), type);
  }
  assert.equal(t('en', 'sev').error, 'ERROR');
  assert.equal(t('es', 'sev').warning, 'AVISO');
});

test('color is used only on a TTY and can be disabled', async () => {
  const web = await createFakeWeb();
  try {
    const args = ['--url', web.warn.base + '/', '--timeout', '400', '--delay', '0'];
    const tty = await runCli(args, { tty: true });
    const noColor = await runCli([...args, '--no-color'], { tty: true });
    const piped = await runCli(args);
    assert.ok(tty.out.includes('\u001b['));
    assert.equal(noColor.out.includes('\u001b['), false);
    assert.equal(piped.out.includes('\u001b['), false);
  } finally {
    await web.close();
  }
});

test('every JS source and test file carries the authorship header', () => {
  const root = path.join(__dirname, '..');
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.js')) files.push(p);
    }
  };
  for (const d of ['src', 'test', 'bin', 'scripts']) walk(path.join(root, d));
  assert.ok(files.length >= 15);
  for (const f of files) assert.ok(fs.readFileSync(f, 'utf8').slice(0, 400).includes(HEADER), f);
});
