// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const { makeFinding } = require('./checks.js');

const PLACEHOLDER_PHRASE = /\bproximamente\b|\bcoming soon\b/;

function normalize(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildMatrix(sites, linkCounts) {
  const names = sites.map((s) => s.name);
  const counts = {};
  for (const a of names) {
    counts[a] = {};
    for (const b of names) {
      if (a === b) continue;
      counts[a][b] = linkCounts.get(a + '\u0000' + b) || 0;
    }
  }
  return { sites: names, counts };
}

/**
 * @param sites [{name,url}] audited sites
 * @param results Map name -> { crawled, pages }
 * @param matrix output of buildMatrix
 */
function sisterFindings(sites, results, matrix) {
  const findings = [];
  if (sites.length < 2) return findings;
  const normNames = sites.map((s) => ({ site: s, norm: normalize(s.name) }));
  for (const a of sites) {
    const r = results.get(a.name);
    if (!r || !r.crawled) continue;
    for (const b of sites) {
      if (a.name === b.name) continue;
      if (matrix.counts[a.name][b.name] === 0) {
        findings.push(makeFinding({ site: a.name, page: a.url, url: b.url }, 'SISTER_SITE_MISSING', { from: a.name, to: b.name }));
      }
    }
    // "Próximamente" / "Coming soon" placeholders standing in for a sister link.
    const seen = new Set();
    for (const page of r.pages) {
      if (!page.parsed) continue;
      for (const line of page.lines) {
        if (line.length > 300) continue;
        const n = normalize(line);
        if (!PLACEHOLDER_PHRASE.test(n)) continue;
        for (const other of normNames) {
          if (other.site.name === a.name || !other.norm) continue;
          if (!n.includes(other.norm)) continue;
          const key = page.url + '\u0000' + other.site.name;
          if (seen.has(key)) continue;
          seen.add(key);
          findings.push(
            makeFinding({ site: a.name, page: page.url, url: other.site.url, text: line.slice(0, 200) }, 'SISTER_PLACEHOLDER', {
              from: a.name,
              to: other.site.name,
            })
          );
        }
      }
    }
  }
  return findings;
}

module.exports = { buildMatrix, sisterFindings, normalize };
