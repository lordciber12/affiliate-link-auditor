// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

// Tests for the committed single-file build (dist/). Everything runs against local fixture
// servers; nothing touches the internet.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createFakeWeb } = require('./helpers/fake-web.js');
const srcCli = require('../src/cli.js');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'affiliate-link-auditor.min.js');
const BIN = path.join(ROOT, 'bin', 'affiliate-link-auditor.js');
const HEADER = '© 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.';
const COMMON = ['--timeout', '400', '--delay', '0', '--concurrency', '8', '--lang', 'en'];

const exec = (file, args, opts) =>
  new Promise((resolve) => {
    execFile(process.execPath, [file, ...args], { timeout: 60000, ...(opts || {}) }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout, stderr });
    });
  });

// Run the dist bundle directly (not through bin/), the same way bin/ does.
const RUNNER =
  'require(' + JSON.stringify(DIST) + ').run(process.argv.slice(1),{stdout:process.stdout,stderr:process.stderr,env:process.env})' +
  '.then(c=>{process.exitCode=c})';
const runDistProcess = (args, opts) => exec('-e', [RUNNER, '--', ...args], opts);

const OTHER_CWD = os.tmpdir();

test('dist file exists, is a single minified file and keeps the copyright banner', () => {
  assert.ok(fs.existsSync(DIST), 'run `npm run build`');
  const text = fs.readFileSync(DIST, 'utf8');
  assert.equal(text.split('\n')[0], '// ' + HEADER);
  assert.ok(text.length < 250 * 1024);
  assert.doesNotMatch(text, /require\(\s*["'`]\.{1,2}\//, 'no relative requires: it must be self-contained');
  assert.doesNotMatch(text, /sourceMappingURL/);
  const srcBytes = fs
    .readdirSync(path.join(ROOT, 'src'))
    .reduce((n, f) => n + fs.statSync(path.join(ROOT, 'src', f)).size, 0);
  assert.ok(text.length < srcBytes * 1.5, 'dist is minified, not a copy of the sources');
  assert.doesNotMatch(text, /function\s+(parseArgs|auditSite|extractLinks)\b/, 'identifiers are mangled');
});

test('dist is up to date with src (rebuilding yields the same bytes)', (t) => {
  let build;
  try {
    ({ build } = require('../scripts/build.js'));
    require.resolve('esbuild');
    require.resolve('javascript-obfuscator');
  } catch (_e) {
    t.skip('devDependencies not installed (run npm ci)');
    return;
  }
  assert.equal(build({ obfuscate: true }), fs.readFileSync(DIST, 'utf8'), 'dist is stale: run `npm run build` and commit');
});

test('dist: --help, --version and --dry-run work (via bin and directly) and match src output', async () => {
  for (const args of [['--help'], ['--version'], ['--dry-run'], ['--dry-run', '--lang', 'en']]) {
    const viaBin = await exec(BIN, args, { cwd: OTHER_CWD });
    const viaDist = await runDistProcess(args, { cwd: OTHER_CWD });
    const viaSrc = await exec(BIN, args, { cwd: OTHER_CWD, env: { ...process.env, ALA_USE_SRC: '1' } });
    assert.equal(viaBin.code, 0, args.join(' '));
    assert.equal(viaDist.code, 0, args.join(' '));
    assert.equal(viaSrc.code, 0, args.join(' '));
    assert.equal(viaBin.stdout, viaSrc.stdout, args.join(' '));
    assert.equal(viaDist.stdout, viaSrc.stdout, args.join(' '));
  }
  const v = await runDistProcess(['--version'], { cwd: OTHER_CWD });
  assert.ok(v.stdout.startsWith('affiliate-link-auditor 1.0.0\n'));
  assert.ok(v.stdout.includes(HEADER));
  const d = await runDistProcess(['--dry-run'], { cwd: OTHER_CWD });
  assert.match(d.stdout, /\(11\)/, 'bundled sites.json (11 sites) is found from another cwd');
  assert.match(d.stdout, /polsia\.io/);
});

test('dist: usage errors exit 2', async () => {
  const r = await runDistProcess(['--definitely-not-an-option'], { cwd: OTHER_CWD });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /Opción desconocida/);
});

test('dist: bundled affiliate-rules.json is loaded from another cwd', async () => {
  const web = await createFakeWeb();
  try {
    // No --rules flag: the bundled amazon rules apply; local fixture hosts are not amazon, so the
    // run must succeed with no affiliate findings, proving the rules file was found and parsed.
    const r = await runDistProcess(['--url', web.clean.base + '/', '--lang', 'en', '--timeout', '400', '--delay', '0', '--no-color'], { cwd: OTHER_CWD });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /Affiliate link audit/);
  } finally {
    await web.close();
  }
});

async function inProcess(run, web, tmp, tag) {
  let out = '';
  const json = path.join(tmp, tag + '.json');
  const code = await run(
    ['--sites', web.sitesFile, '--rules', web.rulesFile, '--expected-tag', 'amazon=mytag-20', '--json', json, ...COMMON],
    { stdout: { write: (s) => ((out += s), true), isTTY: false }, stderr: { write: () => true, isTTY: false }, env: {} }
  );
  return { code, out, report: JSON.parse(fs.readFileSync(json, 'utf8')) };
}

const countTypes = (findings) => {
  const c = {};
  for (const f of findings) c[f.type] = (c[f.type] || 0) + 1;
  return c;
};

test('dist smoke test: same finding types and counts as src against the fixture servers', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ala-dist-'));
  const dist = require(DIST);
  assert.equal(typeof dist.run, 'function');
  // Separate fixture instances: the fixtures contain deliberately stateful (flaky) endpoints.
  const webA = await createFakeWeb();
  const webB = await createFakeWeb();
  try {
    const fromSrc = await inProcess(srcCli.run, webA, tmp, 'src');
    const fromDist = await inProcess(dist.run, webB, tmp, 'dist');
    assert.equal(fromSrc.code, 1);
    assert.equal(fromDist.code, fromSrc.code);
    const a = countTypes(fromSrc.report.findings);
    const b = countTypes(fromDist.report.findings);
    assert.deepEqual(b, a);
    assert.ok(Object.keys(a).length >= 8, 'fixtures exercise many finding types');
    assert.deepEqual(
      fromDist.report.summary.map((s) => [s.site, s.pages_crawled, s.links_checked, s.errors, s.warnings, s.info, s.score]),
      fromSrc.report.summary.map((s) => [s.site, s.pages_crawled, s.links_checked, s.errors, s.warnings, s.info, s.score])
    );
    assert.deepEqual(fromDist.report.matrix.counts, fromSrc.report.matrix.counts);
    assert.equal(fromDist.report.meta.copyright, HEADER);
  } finally {
    await webA.close();
    await webB.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('dist smoke test (separate process, other cwd): CSV/JSON export and exit code 1', async () => {
  const web = await createFakeWeb();
  try {
    const csv = path.join(web.tmp, 'dist.csv');
    const json = path.join(web.tmp, 'dist.json');
    const r = await exec(BIN, ['--sites', web.sitesFile, '--rules', web.rulesFile, '--csv', csv, '--json', json, '--no-color', ...COMMON], { cwd: OTHER_CWD });
    assert.equal(r.code, 1, r.stderr);
    const report = JSON.parse(fs.readFileSync(json, 'utf8'));
    assert.ok(report.findings.some((f) => f.type === 'BROKEN_LINK'));
    assert.ok(fs.readFileSync(csv, 'utf8').startsWith('site,page,url,text,type,severity,message_es,message_en\r\n'));
    const never = await exec(BIN, ['--sites', web.sitesFile, '--rules', web.rulesFile, '--fail-on', 'never', '--quiet', ...COMMON], { cwd: OTHER_CWD });
    assert.equal(never.code, 0);
  } finally {
    await web.close();
  }
});

test('README is bilingual (ES first), states the license position and claims no registered trademark', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.indexOf('# Español') > 0 && readme.indexOf('# Español') < readme.indexOf('# English'));
  assert.ok(readme.includes('Código fuente disponible bajo licencia propietaria; no es open source / Source-available under a proprietary license; not open source'));
  assert.ok(!readme.includes('®'));
});

test('package.json ships dist, src, data files and legal docs; devDependencies are pinned', () => {
  const pkg = require('../package.json');
  for (const f of ['dist/', 'src/', 'bin/', 'sites.json', 'affiliate-rules.json', 'LICENSE', 'NOTICE', 'TRADEMARKS.md', 'USAGE_POLICY.md', 'LICENSING.md', 'SECURITY.md', 'CONTRIBUTING.md', 'README.md']) {
    assert.ok(pkg.files.includes(f), f);
  }
  assert.ok(Object.keys(pkg.devDependencies).length >= 1);
  for (const [name, v] of Object.entries(pkg.devDependencies)) assert.match(v, /^\d+\.\d+\.\d+$/, name);
  assert.equal(pkg.dependencies, undefined);
});
