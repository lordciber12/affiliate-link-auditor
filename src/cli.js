// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const fs = require('node:fs');
const config = require('./config.js');
const { t, helpText, versionText } = require('./i18n.js');
const { compileRules } = require('./affiliate.js');
const { Client, Robots } = require('./crawler.js');
const { auditSite } = require('./checks.js');
const { buildMatrix, sisterFindings } = require('./crosssite.js');
const { buildReport, toCsv, exceedsThreshold, formatConsole } = require('./report.js');

function prescanLang(argv) {
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i]);
    if (a === '--lang' && argv[i + 1] === 'en') return 'en';
    if (a === '--lang=en') return 'en';
  }
  return 'es';
}

function writeFile(file, content, lang, stderr) {
  try {
    fs.writeFileSync(file, content, 'utf8');
    return true;
  } catch (e) {
    stderr.write(t(lang, 'err_prefix') + ': ' + t(lang, 'err_write', { file, reason: e.code || e.message }) + '\n');
    return false;
  }
}

function publicOptions(o, expected) {
  return {
    maxPages: o.maxPages,
    concurrency: o.concurrency,
    timeout: o.timeout,
    delay: o.delay,
    ignoreRobots: o.ignoreRobots,
    expectedTags: expected,
    lang: o.lang,
    failOn: o.failOn,
    dryRun: o.dryRun,
    userAgent: config.USER_AGENT,
  };
}

/**
 * Run the CLI. Never calls process.exit. Returns the exit code:
 * 0 ok, 1 findings at threshold, 2 usage/config error.
 */
async function run(argv, io) {
  const stdout = (io && io.stdout) || process.stdout;
  const stderr = (io && io.stderr) || process.stderr;
  const env = (io && io.env) || process.env;
  let options;
  let sites;
  let rules;
  let expected;
  try {
    options = config.parseArgs(argv);
    if (options.help) {
      stdout.write(helpText(config.VERSION, config.COPYRIGHT));
      return 0;
    }
    if (options.version) {
      stdout.write(versionText(config.VERSION, config.COPYRIGHT));
      return 0;
    }
    sites = config.loadSites(options);
    rules = compileRules(config.loadRules(options.rules));
    expected = config.parseExpectedTags(options.expectedTag);
  } catch (e) {
    if (!(e instanceof config.UsageError)) throw e;
    const lang = options && options.lang ? options.lang : prescanLang(argv);
    stderr.write(t(lang, 'err_prefix') + ': ' + t(lang, e.key, e.params) + '\n' + t(lang, 'see_help') + '\n');
    return 2;
  }

  const lang = options.lang;
  const color = !!(stdout.isTTY && !options.noColor && !env.NO_COLOR);
  const say = (s) => {
    if (!options.quiet) stdout.write(s + '\n');
  };
  const progress = (s) => {
    if (!options.quiet) stderr.write(s + '\n');
  };

  if (options.dryRun) {
    stdout.write(t(lang, 'dry_run_title') + '\n');
    stdout.write(t(lang, 'dry_run_sites') + ' (' + sites.length + '):\n');
    for (const s of sites) stdout.write('  - ' + s.name + ' → ' + s.url + '\n');
    stdout.write(
      'max-pages=' + options.maxPages + ' concurrency=' + options.concurrency + ' timeout=' + options.timeout +
        ' delay=' + options.delay + ' robots=' + (options.ignoreRobots ? 'ignore' : 'respect') + '\n'
    );
    if (options.csv || options.json) stdout.write(t(lang, 'dry_run_no_files') + '\n');
    return 0;
  }

  const client = new Client({ timeout: options.timeout, delay: options.delay });
  const robots = new Robots(client, options.ignoreRobots);
  const auditSites = sites.map((s) => ({ name: s.name, url: s.url, origin: s.origin, origins: new Set([s.origin]) }));
  const ctx = { client, robots, options, rules, expected, sites: auditSites, linkCounts: new Map() };

  const findings = [];
  const siteResults = new Map();
  for (const s of sites) {
    progress(t(lang, 'auditing') + ' ' + s.name + ' (' + s.url + ') …');
    const r = await auditSite(s, ctx);
    siteResults.set(s.name, r);
    findings.push(...r.findings);
  }
  const matrix = buildMatrix(auditSites, ctx.linkCounts);
  findings.push(...sisterFindings(sites, siteResults, matrix));

  const report = buildReport({ sites, options: publicOptions(options, expected), siteResults, findings, matrix });
  const fail = exceedsThreshold(findings, options.failOn);

  stdout.write(formatConsole(report, { lang, color, quiet: options.quiet, verdictFail: fail, failOn: options.failOn }));

  let ioFailed = false;
  if (options.csv) {
    if (writeFile(options.csv, toCsv(findings, { bom: options.bom }), lang, stderr)) say(t(lang, 'csv_written') + ' ' + options.csv);
    else ioFailed = true;
  }
  if (options.json) {
    if (writeFile(options.json, JSON.stringify(report, null, 2) + '\n', lang, stderr)) say(t(lang, 'json_written') + ' ' + options.json);
    else ioFailed = true;
  }
  if (ioFailed) return 2;
  return fail ? 1 : 0;
}


module.exports = { run };
