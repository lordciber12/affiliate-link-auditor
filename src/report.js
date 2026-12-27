// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const { VERSION, TOOL, COPYRIGHT } = require('./config.js');
const { t } = require('./i18n.js');

const CSV_COLUMNS = ['site', 'page', 'url', 'text', 'type', 'severity', 'message_es', 'message_en'];

function csvField(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function toCsv(findings, opts) {
  const o = opts || {};
  const lines = [CSV_COLUMNS.join(',')];
  for (const f of findings) lines.push(CSV_COLUMNS.map((c) => csvField(f[c])).join(','));
  return (o.bom ? '\uFEFF' : '') + lines.join('\r\n') + '\r\n';
}

function score(errors, warnings) {
  return Math.max(0, 100 - 10 * errors - 3 * warnings);
}

function summarize(sites, siteResults, findings) {
  return sites.map((s) => {
    const r = siteResults.get(s.name) || { crawled: 0, linksChecked: 0 };
    const mine = findings.filter((f) => f.site === s.name);
    const counts = {};
    let errors = 0;
    let warnings = 0;
    let info = 0;
    for (const f of mine) {
      counts[f.type] = (counts[f.type] || 0) + 1;
      if (f.severity === 'error') errors++;
      else if (f.severity === 'warning') warnings++;
      else info++;
    }
    return {
      site: s.name,
      url: s.url,
      pages_crawled: r.crawled,
      links_checked: r.linksChecked,
      errors,
      warnings,
      info,
      score: score(errors, warnings),
      counts,
    };
  });
}

function buildReport({ sites, options, siteResults, findings, matrix, generatedAt }) {
  return {
    meta: {
      tool: TOOL,
      version: VERSION,
      generatedAt: generatedAt || new Date().toISOString(),
      copyright: COPYRIGHT,
      sites: sites.map((s) => ({ name: s.name, url: s.url })),
      options,
    },
    summary: summarize(sites, siteResults, findings),
    findings,
    matrix,
  };
}

function exceedsThreshold(findings, failOn) {
  if (failOn === 'never') return false;
  return findings.some((f) => f.severity === 'error' || (failOn === 'warning' && f.severity === 'warning'));
}

function painter(enabled) {
  const wrap = (code) => (s) => (enabled ? '\u001b[' + code + 'm' + s + '\u001b[0m' : s);
  return { red: wrap('31'), yellow: wrap('33'), cyan: wrap('36'), green: wrap('32'), bold: wrap('1'), dim: wrap('2') };
}

function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}

function formatConsole(report, opts) {
  const { lang, color, quiet, verdictFail, failOn } = opts;
  const c = painter(color);
  const out = [];
  const total = { errors: 0, warnings: 0, info: 0, pages: 0, links: 0 };
  for (const s of report.summary) {
    total.errors += s.errors;
    total.warnings += s.warnings;
    total.info += s.info;
    total.pages += s.pages_crawled;
    total.links += s.links_checked;
  }
  const totalLine =
    t(lang, 'totals') + ': ' + total.pages + ' ' + t(lang, 'pages') + ', ' + total.links + ' ' + t(lang, 'links') + ', ' +
    total.errors + ' ' + t(lang, 'errors') + ', ' + total.warnings + ' ' + t(lang, 'warnings') + ', ' + total.info + ' ' + t(lang, 'info');
  if (quiet) {
    out.push(totalLine);
    return out.join('\n') + '\n';
  }
  out.push(c.bold('affiliate-link-auditor ' + report.meta.version + ' — ' + t(lang, 'title')));
  out.push('');
  const nameW = Math.max(t(lang, 'site').length, ...report.summary.map((s) => s.site.length));
  out.push(c.bold(pad(t(lang, 'site'), nameW) + '  ' + pad(t(lang, 'pages'), 6) + pad(t(lang, 'links'), 7) + pad(t(lang, 'errors'), 9) + pad(t(lang, 'warnings'), 9) + pad(t(lang, 'info'), 6) + t(lang, 'score')));
  for (const s of report.summary) {
    const sc = s.score >= 90 ? c.green(String(s.score)) : s.score >= 60 ? c.yellow(String(s.score)) : c.red(String(s.score));
    out.push(
      pad(s.site, nameW) + '  ' + pad(s.pages_crawled, 6) + pad(s.links_checked, 7) +
        (s.errors ? c.red(pad(s.errors, 9)) : pad(s.errors, 9)) +
        (s.warnings ? c.yellow(pad(s.warnings, 9)) : pad(s.warnings, 9)) + pad(s.info, 6) + sc
    );
  }
  out.push('');
  out.push(c.bold(t(lang, 'findings') + ':'));
  const shown = report.findings.filter((f) => f.severity !== 'info');
  if (shown.length === 0) out.push('  ' + t(lang, 'no_findings'));
  const sevColor = { error: c.red, warning: c.yellow, info: c.cyan };
  for (const f of shown) {
    const msg = lang === 'en' ? f.message_en : f.message_es;
    out.push('  ' + sevColor[f.severity](pad(t(lang, 'sev')[f.severity], 8)) + ' ' + c.bold(f.type) + ' [' + f.site + ']');
    out.push('      ' + msg);
    if (f.page && f.page !== f.url) out.push(c.dim('      page: ' + f.page));
    if (f.url) out.push(c.dim('      url:  ' + f.url));
    if (f.text) out.push(c.dim('      text: ' + f.text));
  }
  if (report.matrix.sites.length > 1) {
    out.push('');
    out.push(c.bold(t(lang, 'matrix')));
    const names = report.matrix.sites;
    const w = Math.max(...names.map((n) => n.length)) + 2;
    out.push(pad('', w + 4) + names.map((n, i) => pad(String(i + 1), 4)).join(''));
    names.forEach((a, i) => {
      out.push(pad(i + 1 + '.', 4) + pad(a, w) + names.map((b) => pad(a === b ? '-' : report.matrix.counts[a][b], 4)).join(''));
    });
  }
  out.push('');
  out.push(c.bold(totalLine));
  out.push(verdictFail ? c.red(t(lang, 'verdict_fail')) : failOn === 'never' ? '' : c.green(t(lang, 'verdict_ok')));
  return out.filter((l, i, a) => !(l === '' && i === a.length - 1)).join('\n') + '\n';
}

module.exports = { CSV_COLUMNS, csvField, toCsv, buildReport, summarize, score, exceedsThreshold, formatConsole };
