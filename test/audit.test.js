// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createFakeWeb, runCli } = require('./helpers/fake-web.js');

const COMMON = ['--timeout', '400', '--delay', '0', '--concurrency', '8'];
let web;
let main; // { code, out, report, csv }

const of = (type, filter) => main.report.findings.filter((f) => f.type === type && (!filter || filter(f)));
const urlEnds = (suffix) => (f) => f.url.endsWith(suffix);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

test.before(async () => {
  web = await createFakeWeb();
  const json = path.join(web.tmp, 'main.json');
  const csv = path.join(web.tmp, 'main.csv');
  const r = await runCli([
    '--sites', web.sitesFile, '--rules', web.rulesFile, '--expected-tag', 'amazon=mytag-20',
    '--lang', 'en', '--json', json, '--csv', csv, '--bom', ...COMMON,
  ]);
  main = { ...r, report: readJson(json), csv: fs.readFileSync(csv, 'utf8') };
});

test.after(async () => {
  await web.close();
});

test('main audit run exits 1 because errors were found', () => {
  assert.equal(main.code, 1);
});

test('404, timeout and redirect loops => BROKEN_LINK; healthy, redirect, HEAD-less and flaky links are fine', () => {
  const broken = of('BROKEN_LINK', (f) => f.site === 'Alpha Site');
  const by = (suffix) => broken.find(urlEnds(suffix));
  assert.match(by('/missing').message_en, /404/);
  assert.match(by('/hang').message_en, /TIMEOUT/);
  assert.match(by('/loop').message_en, /TOO_MANY_REDIRECTS/);
  assert.match(by('/p/gone?tag=mytag-20').message_es, /404/);
  for (const ok of ['/about', '/redir', '/nohead', '/flaky', '/p/flaky2?tag=mytag-20']) {
    assert.equal(broken.find(urlEnds(ok)), undefined, ok);
  }
  assert.equal(of('BROKEN_LINK', (f) => f.site === 'Gamma Site').length, 1);
});

test('empty hrefs: missing, "", "#", javascript:void(0); named anchors and #fragments are ignored', () => {
  const empties = of('EMPTY_LINK');
  assert.equal(empties.length, 4);
  assert.deepEqual(empties.map((f) => f.url).sort(), ['', '', '#', 'javascript:void(0)']);
  assert.ok(empties.every((f) => f.severity === 'warning'));
});

test('affiliate findings: missing, empty, placeholders (plain and {{template}}), mismatch; correct tag is silent', () => {
  assert.equal(of('AFFILIATE_TAG_MISSING').length, 1);
  assert.ok(of('AFFILIATE_TAG_MISSING')[0].url.endsWith('/p/notag'));
  assert.equal(of('AFFILIATE_TAG_EMPTY').length, 1);
  assert.equal(of('AFFILIATE_TAG_PLACEHOLDER').length, 2);
  assert.equal(of('AFFILIATE_TAG_MISMATCH').length, 1);
  const affiliate = main.report.findings.filter((f) => f.type.startsWith('AFFILIATE_'));
  assert.equal(affiliate.find((f) => f.url.includes('/p/good')), undefined);
  assert.equal(affiliate.find((f) => f.site === 'Gamma Site'), undefined);
});

test('external 403 => UNVERIFIED_LINK warning (not an error)', () => {
  const u = of('UNVERIFIED_LINK');
  assert.equal(u.length, 1);
  assert.equal(u[0].severity, 'warning');
  assert.ok(u[0].url.includes('/p/forbidden'));
  assert.equal(of('BROKEN_LINK').find(urlEnds('/p/forbidden?tag=mytag-20')), undefined);
});

test('cross-site matrix and missing sisters', () => {
  const m = main.report.matrix;
  assert.deepEqual(m.sites, ['Alpha Site', 'Beta Site', 'Gamma Site']);
  assert.equal(m.counts['Alpha Site']['Beta Site'], 1);
  assert.equal(m.counts['Alpha Site']['Gamma Site'], 1);
  assert.equal(m.counts['Beta Site']['Alpha Site'], 1);
  assert.equal(m.counts['Beta Site']['Gamma Site'], 0);
  assert.equal(m.counts['Gamma Site']['Alpha Site'], 0);
  assert.equal(m.counts['Gamma Site']['Beta Site'], 0);
  assert.equal(of('CROSS_SITE_LINK').length, 3);
  assert.ok(of('CROSS_SITE_LINK').every((f) => f.severity === 'info'));
  const missing = of('SISTER_SITE_MISSING').map((f) => f.site + '>' + f.message_en.split('sister site ')[1].split(' on')[0]).sort();
  assert.deepEqual(missing, ['Beta Site>Gamma Site', 'Gamma Site>Alpha Site', 'Gamma Site>Beta Site']);
});

test('"Próximamente" / "Coming soon" sister placeholders', () => {
  const p = of('SISTER_PLACEHOLDER');
  assert.equal(p.length, 2);
  assert.ok(p.every((f) => f.site === 'Beta Site' && f.severity === 'warning'));
  assert.ok(p.some((f) => /Próximamente/.test(f.text)));
  assert.ok(p.some((f) => /Coming soon/.test(f.text)));
});

test('robots.txt Disallow is respected by default', () => {
  assert.equal(web.alpha.log.filter((l) => l.path.startsWith('/private/')).length, 0);
});

test('every finding has the documented shape and both languages', () => {
  const keys = ['site', 'page', 'url', 'text', 'type', 'severity', 'message_es', 'message_en'];
  for (const f of main.report.findings) {
    assert.deepEqual(Object.keys(f), keys);
    assert.ok(['error', 'warning', 'info'].includes(f.severity));
    assert.ok(f.message_es && f.message_en && f.message_es !== f.message_en);
  }
});

test('JSON schema: meta, summary, findings, matrix', () => {
  const r = main.report;
  assert.deepEqual(Object.keys(r), ['meta', 'summary', 'findings', 'matrix']);
  assert.equal(r.meta.tool, 'affiliate-link-auditor');
  assert.equal(r.meta.version, '1.0.0');
  assert.ok(!Number.isNaN(Date.parse(r.meta.generatedAt)));
  assert.match(r.meta.copyright, /^© 2026 Anthony Atencio \/ ElementX Corporation\. All rights reserved except as granted in LICENSE\./);
  assert.equal(r.meta.sites.length, 3);
  assert.equal(r.meta.options.maxPages, 25);
  assert.equal(r.meta.options.timeout, 400);
  assert.equal(r.meta.options.lang, 'en');
  assert.equal(r.summary.length, 3);
  for (const s of r.summary) {
    for (const k of ['site', 'url', 'pages_crawled', 'links_checked', 'errors', 'warnings', 'info', 'score', 'counts']) assert.ok(k in s, k);
    assert.ok(s.score >= 0 && s.score <= 100);
  }
  const alpha = r.summary.find((s) => s.site === 'Alpha Site');
  assert.equal(alpha.errors, r.findings.filter((f) => f.site === 'Alpha Site' && f.severity === 'error').length);
  assert.equal(alpha.counts.EMPTY_LINK, 4);
  assert.ok(r.summary.find((s) => s.site === 'Beta Site').score > alpha.score);
});

test('CSV export: BOM, header, escaping of commas/quotes/accents', () => {
  assert.ok(main.csv.startsWith('\uFEFFsite,page,url,text,type,severity,message_es,message_en\r\n'));
  assert.ok(main.csv.includes('"Tienda, ""oferta"" ñandú café"'));
  assert.ok(main.csv.endsWith('\r\n'));
});

test('console output: English, no ANSI colors when not a TTY', () => {
  assert.match(main.out, /Affiliate link audit/);
  assert.match(main.out, /Cross-site link matrix/);
  assert.equal(main.out.includes('\u001b['), false);
});

test('--max-pages limits the crawl', async () => {
  const json = path.join(web.tmp, 'mp.json');
  await runCli(['--url', web.gamma.base + '/', '--max-pages', '3', '--json', json, ...COMMON]);
  assert.equal(readJson(json).summary[0].pages_crawled, 3);
});

test('--ignore-robots crawls disallowed paths and skips robots.txt', async () => {
  const before = web.alpha.log.length;
  await runCli(['--url', web.alpha.base + '/', '--ignore-robots', '--quiet', ...COMMON]);
  const fresh = web.alpha.log.slice(before);
  assert.ok(fresh.some((l) => l.path.startsWith('/private/')));
  assert.equal(fresh.some((l) => l.path === '/robots.txt'), false);
});

test('only GET and HEAD are ever sent, never with cookies or auth', () => {
  for (const s of [web.alpha, web.beta, web.gamma, web.store]) {
    for (const l of s.log) {
      assert.ok(l.method === 'GET' || l.method === 'HEAD', l.method);
      assert.equal(l.headers.cookie, undefined);
      assert.equal(l.headers.authorization, undefined);
      assert.match(l.headers['user-agent'], /^affiliate-link-auditor\//);
    }
  }
});

test('exit codes follow --fail-on', async () => {
  const warnOnly = ['--url', web.warn.base + '/', ...COMMON];
  assert.equal((await runCli(warnOnly)).code, 0);
  assert.equal((await runCli([...warnOnly, '--fail-on', 'warning'])).code, 1);
  assert.equal((await runCli([...warnOnly, '--fail-on', 'never'])).code, 0);
  const clean = ['--url', web.clean.base + '/', '--rules', web.rulesFile, ...COMMON];
  assert.equal((await runCli([...clean, '--fail-on', 'warning'])).code, 0);
  const bad = ['--url', web.alpha.base + '/', '--rules', web.rulesFile, ...COMMON];
  assert.equal((await runCli([...bad, '--fail-on', 'never'])).code, 0);
  assert.equal((await runCli(bad)).code, 1);
});

test('unreachable seed => PAGE_ERROR', async () => {
  const json = path.join(web.tmp, 'pe.json');
  const r = await runCli(['--url', 'http://127.0.0.1:1/', '--json', json, ...COMMON]);
  assert.equal(readJson(json).findings[0].type, 'PAGE_ERROR');
  assert.equal(r.code, 1);
});

test('--quiet prints only the total line', async () => {
  const r = await runCli(['--url', web.clean.base + '/', '--rules', web.rulesFile, '--quiet', ...COMMON]);
  assert.equal(r.out.trim().split('\n').length, 1);
  assert.equal(r.err, '');
});
