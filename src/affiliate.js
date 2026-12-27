// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

/**
 * Affiliate tag rules. Pure functions, no network.
 * Each result: { type, params } where type is an AFFILIATE_TAG_* finding type.
 */

function compileRules(rules) {
  const programs = (rules.programs || []).map((p) => ({
    id: String(p.id),
    param: p.param || null,
    required: p.required !== false && !!p.param,
    hostRe: p.hostPattern ? new RegExp(p.hostPattern, 'i') : null,
    hosts: (p.hosts || []).map((h) => String(h).toLowerCase()),
  }));
  return {
    programs,
    genericParams: (rules.genericParams || []).map((s) => String(s).toLowerCase()),
    placeholders: (rules.placeholderPatterns || []).map((s) => new RegExp(s, 'i')),
    unverified: new Set(rules.unverifiedStatuses || [401, 403, 429, 503, 999]),
  };
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch (_e) {
    return s;
  }
}

function isPlaceholder(value, compiled) {
  const v = String(value).trim();
  const d = safeDecode(v).trim();
  return compiled.placeholders.some((re) => re.test(v) || re.test(d));
}

function findProgram(url, compiled) {
  const host = url.hostname.toLowerCase();
  for (const p of compiled.programs) {
    if (p.hosts.includes(host)) return p;
    if (p.hostRe && p.hostRe.test(host)) return p;
  }
  return null;
}

function queryEntries(url) {
  // Own splitter: URLSearchParams would turn "+" into spaces and hide placeholders.
  const out = [];
  const q = url.search.replace(/^\?/, '');
  if (!q) return out;
  for (const part of q.split(/[&;]/)) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const rawName = eq === -1 ? part : part.slice(0, eq);
    const rawValue = eq === -1 ? '' : part.slice(eq + 1);
    out.push({ name: safeDecode(rawName.replace(/\+/g, ' ')).toLowerCase(), value: safeDecode(rawValue.replace(/\+/g, ' ')) });
  }
  return out;
}

function evaluateValue(program, param, value, compiled, expectedValue) {
  if (value.trim() === '') return { type: 'AFFILIATE_TAG_EMPTY', params: { param, program } };
  if (isPlaceholder(value, compiled)) {
    return { type: 'AFFILIATE_TAG_PLACEHOLDER', params: { param, program, value } };
  }
  if (expectedValue && value !== expectedValue) {
    return { type: 'AFFILIATE_TAG_MISMATCH', params: { param, program, value, expected: expectedValue } };
  }
  return null;
}

/**
 * @param {URL} url resolved link
 * @param {object} compiled output of compileRules
 * @param {Object<string,string>} expected e.g. { amazon: 'mytag-20', generic: 'abc' }
 * @returns {Array<{type:string, params:object}>}
 */
function checkAffiliate(url, compiled, expected) {
  const exp = expected || {};
  const program = findProgram(url, compiled);
  const entries = queryEntries(url);
  const results = [];

  if (program && program.param) {
    const matches = entries.filter((e) => e.name === program.param.toLowerCase());
    if (matches.length === 0) {
      if (program.required) {
        results.push({ type: 'AFFILIATE_TAG_MISSING', params: { param: program.param, program: program.id } });
      }
      return results;
    }
    for (const m of matches) {
      const r = evaluateValue(program.id, program.param, m.value, compiled, exp[program.id]);
      if (r) results.push(r);
    }
    return results;
  }

  if (program) {
    // Short links: the tag is embedded server-side; only template leftovers can be detected.
    return results;
  }

  for (const e of entries) {
    if (!compiled.genericParams.includes(e.name)) continue;
    const r = evaluateValue('generic', e.name, e.value, compiled, exp.generic);
    if (r) results.push(r);
  }
  return results;
}

module.exports = { compileRules, checkAffiliate, isPlaceholder, findProgram };
