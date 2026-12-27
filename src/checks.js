// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const { findingMessage, pageReason } = require('./i18n.js');
const { checkAffiliate } = require('./affiliate.js');
const { crawlSite, mapLimit } = require('./crawler.js');

const SEVERITY = {
  BROKEN_LINK: 'error',
  UNVERIFIED_LINK: 'warning',
  EMPTY_LINK: 'warning',
  AFFILIATE_TAG_MISSING: 'error',
  AFFILIATE_TAG_EMPTY: 'error',
  AFFILIATE_TAG_PLACEHOLDER: 'error',
  AFFILIATE_TAG_MISMATCH: 'error',
  CROSS_SITE_LINK: 'info',
  SISTER_SITE_MISSING: 'warning',
  SISTER_PLACEHOLDER: 'warning',
  PAGE_ERROR: 'error',
};

function makeFinding(base, type, params, severity) {
  return {
    site: base.site,
    page: base.page || '',
    url: base.url || '',
    text: base.text || '',
    type,
    severity: severity || SEVERITY[type],
    message_es: findingMessage(type, 'es', params),
    message_en: findingMessage(type, 'en', params),
  };
}

const EMPTY_JS = /^javascript:\s*(?:void\s*\(\s*0?\s*\)|;|void\s+0)?\s*;?$/i;

function isEmptyHref(href) {
  if (href === null || href === undefined) return true;
  const h = String(href).trim();
  return h === '' || h === '#' || EMPTY_JS.test(h);
}

function siteOfOrigin(origin, sites) {
  return sites.find((s) => s.origins.has(origin)) || null;
}

/**
 * Audit one site. ctx = { client, robots, options, rules, expected, sites, linkCounts }
 * - sites: [{ name, origin, origins:Set }] all audited sites (for cross-site detection)
 * - linkCounts: Map "from\u0000to" -> number (mutated)
 * Returns { findings, pages, linksChecked, crawled, sisterPlaceholders, linkedSisters }
 */
async function auditSite(site, ctx) {
  const { client, robots, rules, expected } = ctx;
  const findings = [];
  const crawl = await crawlSite(site, ctx);
  const self = ctx.sites.find((s) => s.name === site.name);
  for (const o of crawl.internalOrigins) self.origins.add(o);

  const pageError = (kind, params, severity) => {
    const f = makeFinding({ site: site.name, page: site.url, url: site.url }, 'PAGE_ERROR', {}, severity);
    f.message_es = findingMessage('PAGE_ERROR', 'es', { reason: pageReason('es', kind, params) });
    f.message_en = findingMessage('PAGE_ERROR', 'en', { reason: pageReason('en', kind, params) });
    return f;
  };

  if (crawl.seedBlocked) {
    findings.push(pageError('robots', {}, 'warning'));
    return { findings, pages: crawl.pages, crawled: 0, linksChecked: 0 };
  }

  const seedPage = crawl.pages[0];
  if (seedPage && seedPage.error) findings.push(pageError('net', { error: seedPage.error }));
  else if (seedPage && seedPage.status >= 400) findings.push(pageError('http', { status: seedPage.status }));

  // Collect link occurrences (deduped per page).
  const occurrences = [];
  const dedupe = new Set();
  for (const page of crawl.pages) {
    if (!page.parsed) continue;
    for (const link of page.links) {
      if (link.href === null && link.name) continue; // named anchor, not a link
      if (isEmptyHref(link.href)) {
        const key = ['E', page.url, link.text, link.href].join('\u0000');
        if (dedupe.has(key)) continue;
        dedupe.add(key);
        findings.push(
          makeFinding({ site: site.name, page: page.url, url: link.href === null ? '' : link.href.trim(), text: link.text }, 'EMPTY_LINK', {})
        );
        continue;
      }
      const h = link.href.trim();
      if (h.startsWith('#')) continue;
      let u;
      try {
        u = new URL(h, page.base);
      } catch (_e) {
        continue;
      }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      u.hash = '';
      const key = ['L', page.url, u.href, link.text].join('\u0000');
      if (dedupe.has(key)) continue;
      dedupe.add(key);
      occurrences.push({ page: page.url, url: u, text: link.text });
    }
  }

  // Status checks (deduped by URL, cached across sites).
  const toCheck = [];
  const queued = new Set();
  for (const occ of occurrences) {
    const internal = crawl.internalOrigins.has(occ.url.origin);
    occ.internal = internal;
    if (queued.has(occ.url.href)) continue;
    queued.add(occ.url.href);
    toCheck.push(occ.url.href);
  }
  const statuses = new Map();
  await mapLimit(toCheck, ctx.options.concurrency, async (href) => {
    if (crawl.internalOrigins.has(new URL(href).origin) && !(await robots.allowed(href))) {
      statuses.set(href, null); // disallowed by robots.txt: never requested
      return;
    }
    statuses.set(href, await client.checkUrl(href));
  });

  for (const occ of occurrences) {
    const base = { site: site.name, page: occ.page, url: occ.url.href, text: occ.text };
    const res = statuses.get(occ.url.href);
    if (res) {
      if (res.error) {
        findings.push(makeFinding(base, 'BROKEN_LINK', { error: res.error }));
      } else if (res.status >= 400) {
        if (!occ.internal && rules.unverified.has(res.status)) {
          findings.push(makeFinding(base, 'UNVERIFIED_LINK', { status: res.status }));
        } else {
          findings.push(makeFinding(base, 'BROKEN_LINK', { status: res.status }));
        }
      }
    }
    for (const a of checkAffiliate(occ.url, rules, expected)) {
      findings.push(makeFinding(base, a.type, a.params));
    }
    if (!occ.internal) {
      const target = siteOfOrigin(occ.url.origin, ctx.sites);
      if (target && target.name !== site.name) {
        const k = site.name + '\u0000' + target.name;
        ctx.linkCounts.set(k, (ctx.linkCounts.get(k) || 0) + 1);
        findings.push(makeFinding(base, 'CROSS_SITE_LINK', { from: site.name, to: target.name }));
      }
    }
  }

  return { findings, pages: crawl.pages, crawled: crawl.pages.length, linksChecked: toCheck.length };
}

module.exports = { SEVERITY, makeFinding, auditSite, isEmptyHref };
