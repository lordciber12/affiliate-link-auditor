// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const pkg = require('../package.json');

const TOOL = 'affiliate-link-auditor';
const VERSION = pkg.version;
const COPYRIGHT =
  '© 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. ' +
  'Unauthorized copying or redistribution is prohibited. See LICENSE.';
const REPO_URL = 'https://github.com/lordciber12/affiliate-link-auditor';
const USER_AGENT = TOOL + '/' + VERSION + ' (+' + REPO_URL + ')';

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const DEFAULTS = Object.freeze({
  maxPages: 25,
  concurrency: 4,
  timeout: 10000,
  delay: 150,
  lang: 'es',
  failOn: 'error',
});

const BUNDLED_SITES = path.join(__dirname, '..', 'sites.json');
const BUNDLED_RULES = path.join(__dirname, '..', 'affiliate-rules.json');

class UsageError extends Error {
  constructor(key, params) {
    super(key);
    this.name = 'UsageError';
    this.key = key;
    this.params = params || {};
  }
}

// flag name -> { key, type }
const VALUE_FLAGS = {
  '--sites': { key: 'sites', type: 'string' },
  '--url': { key: 'urls', type: 'list' },
  '--max-pages': { key: 'maxPages', type: 'int', min: 1, max: 10000 },
  '--concurrency': { key: 'concurrency', type: 'int', min: 1, max: 64 },
  '--timeout': { key: 'timeout', type: 'int', min: 1, max: 600000 },
  '--delay': { key: 'delay', type: 'int', min: 0, max: 600000 },
  '--expected-tag': { key: 'expectedTag', type: 'list' },
  '--rules': { key: 'rules', type: 'string' },
  '--lang': { key: 'lang', type: 'enum', values: ['es', 'en'] },
  '--csv': { key: 'csv', type: 'string' },
  '--json': { key: 'json', type: 'string' },
  '--fail-on': { key: 'failOn', type: 'enum', values: ['error', 'warning', 'never'] },
};

const BOOL_FLAGS = {
  '--ignore-robots': 'ignoreRobots',
  '--no-color': 'noColor',
  '--bom': 'bom',
  '--quiet': 'quiet',
  '--dry-run': 'dryRun',
  '--help': 'help',
  '-h': 'help',
  '--version': 'version',
  '-v': 'version',
};

function parseArgs(argv) {
  const o = {
    sites: null,
    urls: [],
    maxPages: DEFAULTS.maxPages,
    concurrency: DEFAULTS.concurrency,
    timeout: DEFAULTS.timeout,
    delay: DEFAULTS.delay,
    expectedTag: [],
    rules: null,
    lang: DEFAULTS.lang,
    csv: null,
    json: null,
    failOn: DEFAULTS.failOn,
    ignoreRobots: false,
    noColor: false,
    bom: false,
    quiet: false,
    dryRun: false,
    help: false,
    version: false,
  };
  for (let i = 0; i < argv.length; i++) {
    let arg = String(argv[i]);
    let inline = null;
    if (arg.startsWith('--') && arg.includes('=')) {
      const eq = arg.indexOf('=');
      inline = arg.slice(eq + 1);
      arg = arg.slice(0, eq);
    }
    if (Object.prototype.hasOwnProperty.call(BOOL_FLAGS, arg)) {
      if (inline !== null) throw new UsageError('err_flag_no_value', { flag: arg });
      o[BOOL_FLAGS[arg]] = true;
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(VALUE_FLAGS, arg)) {
      throw new UsageError('err_unknown_option', { flag: arg });
    }
    const spec = VALUE_FLAGS[arg];
    let value = inline;
    if (value === null) {
      if (i + 1 >= argv.length) throw new UsageError('err_missing_value', { flag: arg });
      value = String(argv[++i]);
    }
    switch (spec.type) {
      case 'string':
        if (value === '') throw new UsageError('err_missing_value', { flag: arg });
        o[spec.key] = value;
        break;
      case 'list':
        if (value === '') throw new UsageError('err_missing_value', { flag: arg });
        o[spec.key].push(value);
        break;
      case 'int': {
        if (!/^\d+$/.test(value)) throw new UsageError('err_bad_number', { flag: arg, value });
        const n = Number(value);
        if (n < spec.min || n > spec.max) throw new UsageError('err_bad_number', { flag: arg, value });
        o[spec.key] = n;
        break;
      }
      case 'enum':
        if (!spec.values.includes(value)) {
          throw new UsageError('err_bad_enum', { flag: arg, value, values: spec.values.join('|') });
        }
        o[spec.key] = value;
        break;
      default:
        break;
    }
  }
  return o;
}

function parseHttpUrl(value) {
  let u;
  try {
    u = new URL(String(value));
  } catch (_e) {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  return u;
}

function readJsonFile(file, errKey) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    throw new UsageError(errKey, { file, reason: e.code || e.message });
  }
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new UsageError('err_bad_json', { file, reason: e.message });
  }
}

function normalizeSites(data, file) {
  let entries;
  if (Array.isArray(data)) {
    entries = data.map((x) => [x && x.name, x && x.url]);
  } else if (data && typeof data === 'object') {
    entries = Object.entries(data);
  } else {
    throw new UsageError('err_sites_format', { file });
  }
  if (entries.length === 0) throw new UsageError('err_sites_empty', { file });
  return entries.map(([name, url]) => {
    const u = typeof url === 'string' ? parseHttpUrl(url) : null;
    if (typeof name !== 'string' || !name.trim() || !u) {
      throw new UsageError('err_bad_site', { file, name: String(name), url: String(url) });
    }
    return { name: name.trim(), url: u.href, origin: u.origin };
  });
}

function loadSites(options) {
  const sites = [];
  if (options.sites) {
    sites.push(...normalizeSites(readJsonFile(options.sites, 'err_read_sites'), options.sites));
  }
  for (const raw of options.urls) {
    const u = parseHttpUrl(raw);
    if (!u) throw new UsageError('err_bad_url', { value: raw });
    sites.push({ name: u.host, url: u.href, origin: u.origin });
  }
  if (sites.length === 0) {
    sites.push(...normalizeSites(readJsonFile(BUNDLED_SITES, 'err_read_sites'), BUNDLED_SITES));
  }
  // Disambiguate duplicate names so reports stay unambiguous.
  const seen = new Map();
  for (const s of sites) {
    const n = (seen.get(s.name) || 0) + 1;
    seen.set(s.name, n);
    if (n > 1) s.name = s.name + ' (' + n + ')';
  }
  return sites;
}

function loadRules(file) {
  const data = readJsonFile(file || BUNDLED_RULES, 'err_read_rules');
  if (!data || typeof data !== 'object' || !Array.isArray(data.programs)) {
    throw new UsageError('err_rules_format', { file: file || BUNDLED_RULES });
  }
  return data;
}

function parseExpectedTags(list) {
  const out = {};
  for (const item of list) {
    const eq = item.indexOf('=');
    if (eq <= 0 || eq === item.length - 1) throw new UsageError('err_bad_expected_tag', { value: item });
    out[item.slice(0, eq).trim().toLowerCase()] = item.slice(eq + 1).trim();
  }
  return out;
}

module.exports = {
  TOOL,
  VERSION,
  COPYRIGHT,
  REPO_URL,
  USER_AGENT,
  MAX_REDIRECTS,
  MAX_BODY_BYTES,
  DEFAULTS,
  UsageError,
  parseArgs,
  parseHttpUrl,
  loadSites,
  loadRules,
  parseExpectedTags,
  normalizeSites,
};
