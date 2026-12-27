// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const { USER_AGENT, MAX_REDIRECTS, MAX_BODY_BYTES } = require('./config.js');
const { extractLinks, extractBaseHref, extractTextLines } = require('./html.js');

const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const SKIP_EXT = /\.(?:jpe?g|png|gif|webp|svg|ico|bmp|avif|pdf|zip|gz|tar|rar|7z|mp3|mp4|webm|mov|avi|wav|ogg|css|js|mjs|json|xml|woff2?|ttf|eot|doc|docx|xls|xlsx|ppt|pptx|csv|txt|exe|dmg|apk)$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = [];
  const n = Math.max(1, Math.min(limit, items.length));
  for (let w = 0; w < n; w++) {
    workers.push(
      (async () => {
        while (true) {
          const i = next++;
          if (i >= items.length) return;
          results[i] = await fn(items[i], i);
        }
      })()
    );
  }
  await Promise.all(workers);
  return results;
}

function errorCode(err) {
  if (!err) return 'ERROR';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'TIMEOUT';
  const c = err.cause && (err.cause.code || err.cause.name);
  if (c === 'UND_ERR_CONNECT_TIMEOUT' || c === 'UND_ERR_HEADERS_TIMEOUT' || c === 'UND_ERR_BODY_TIMEOUT') return 'TIMEOUT';
  return String(c || err.code || err.message || 'ERROR').slice(0, 60);
}

async function readCapped(res, maxBytes) {
  if (!res.body) return { body: '', truncated: false };
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.length > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - total));
      total = maxBytes;
      truncated = true;
      try {
        await reader.cancel();
      } catch (_e) {
        /* ignore */
      }
      break;
    }
    chunks.push(value);
    total += value.length;
  }
  return { body: Buffer.concat(chunks).toString('utf8'), truncated };
}

async function discard(res) {
  try {
    if (res.body) await res.body.cancel();
  } catch (_e) {
    /* ignore */
  }
}

/**
 * Single logical request: follows up to MAX_REDIRECTS redirects manually,
 * http/https only, no cookies or credentials, body capped.
 * Never throws; returns { status, finalUrl, contentType, body, truncated, error }.
 */
async function request(url, opts) {
  const o = opts || {};
  const method = o.method === 'HEAD' ? 'HEAD' : 'GET';
  const maxBytes = o.maxBytes || MAX_BODY_BYTES;
  const maxRedirects = o.maxRedirects === undefined ? MAX_REDIRECTS : o.maxRedirects;
  const bodyRe = o.bodyTypes || /html|xml|^text\//i;
  const signal = AbortSignal.timeout(o.timeout || 10000);
  let current = url;
  const result = { status: 0, finalUrl: url, contentType: '', body: '', truncated: false, error: null, redirects: 0 };
  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      let u;
      try {
        u = new URL(current);
      } catch (_e) {
        result.error = 'INVALID_URL';
        return result;
      }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        result.error = 'UNSUPPORTED_PROTOCOL';
        return result;
      }
      if (u.username || u.password) {
        result.error = 'CREDENTIALS_IN_URL';
        return result;
      }
      if (o.beforeRequest) await o.beforeRequest(u);
      const res = await fetch(u.href, {
        method,
        redirect: 'manual',
        credentials: 'omit',
        signal,
        headers: { 'user-agent': o.userAgent || USER_AGENT, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
      });
      result.finalUrl = u.href;
      result.status = res.status;
      result.contentType = res.headers.get('content-type') || '';
      const loc = res.headers.get('location');
      if (REDIRECT_CODES.has(res.status) && loc) {
        await discard(res);
        if (hop === maxRedirects) {
          result.error = 'TOO_MANY_REDIRECTS';
          return result;
        }
        try {
          current = new URL(loc, u).href;
        } catch (_e) {
          result.error = 'INVALID_REDIRECT';
          return result;
        }
        result.redirects++;
        continue;
      }
      if (method === 'GET' && o.wantBody && res.status < 400 && (!result.contentType || bodyRe.test(result.contentType))) {
        const { body, truncated } = await readCapped(res, maxBytes);
        result.body = body;
        result.truncated = truncated;
      } else {
        await discard(res);
      }
      return result;
    }
  } catch (err) {
    result.error = errorCode(err);
    result.status = 0;
  }
  return result;
}

/** HTTP client: per-host politeness delay, link-status cache. */
class Client {
  constructor(opts) {
    this.timeout = opts.timeout;
    this.delay = opts.delay;
    this.userAgent = opts.userAgent || USER_AGENT;
    this.maxBytes = opts.maxBytes || MAX_BODY_BYTES;
    this.nextSlot = new Map();
    this.cache = new Map();
    this.requestCount = 0;
  }

  async throttle(u) {
    if (!this.delay) return;
    const now = Date.now();
    const slot = Math.max(now, this.nextSlot.get(u.host) || 0);
    this.nextSlot.set(u.host, slot + this.delay);
    if (slot > now) await sleep(slot - now);
  }

  _req(url, method, wantBody) {
    return request(url, {
      method,
      wantBody,
      timeout: this.timeout,
      userAgent: this.userAgent,
      maxBytes: this.maxBytes,
      beforeRequest: async (u) => {
        await this.throttle(u);
        this.requestCount++;
      },
    });
  }

  /** GET with body, one retry on network error / 5xx. */
  async fetchPage(url) {
    let r = await this._req(url, 'GET', true);
    if (r.error || r.status >= 500) r = await this._req(url, 'GET', true);
    return r;
  }

  /** Plain text resource such as robots.txt (single attempt). */
  async fetchText(url) {
    return this._req(url, 'GET', true);
  }

  /** Link status: HEAD, GET fallback, one retry on network errors/5xx. Cached per URL. */
  checkUrl(url) {
    if (!this.cache.has(url)) {
      this.cache.set(
        url,
        (async () => {
          let r = await this._req(url, 'HEAD', false);
          if (r.error || r.status >= 400) r = await this._req(url, 'GET', false);
          if (r.error || r.status >= 500) r = await this._req(url, 'GET', false);
          return { status: r.status, error: r.error, finalUrl: r.finalUrl };
        })()
      );
    }
    return this.cache.get(url);
  }

  remember(url, res) {
    if (!this.cache.has(url)) this.cache.set(url, Promise.resolve({ status: res.status, error: res.error, finalUrl: res.finalUrl }));
  }
}

// ---------------------------------------------------------------- robots.txt

function parseRobots(text, agentToken) {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === 'user-agent') {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === 'allow' || field === 'disallow') {
      lastWasAgent = false;
      if (cur && value !== '') cur.rules.push({ allow: field === 'allow', pattern: value });
    } else {
      lastWasAgent = false;
    }
  }
  const token = agentToken.toLowerCase();
  let chosen = groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  if (chosen.length === 0) chosen = groups.filter((g) => g.agents.includes('*'));
  const rules = [];
  for (const g of chosen) rules.push(...g.rules);
  return rules.map((r) => {
    const anchored = r.pattern.endsWith('$');
    const body = anchored ? r.pattern.slice(0, -1) : r.pattern;
    const re = new RegExp('^' + body.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (anchored ? '$' : ''));
    return { allow: r.allow, re, len: r.pattern.length };
  });
}

function robotsAllows(rules, pathAndQuery) {
  let best = null;
  for (const r of rules) {
    if (!r.re.test(pathAndQuery)) continue;
    if (!best || r.len > best.len || (r.len === best.len && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

class Robots {
  constructor(client, ignore) {
    this.client = client;
    this.ignore = !!ignore;
    this.byOrigin = new Map();
  }

  async load(origin) {
    if (this.ignore) return [];
    if (!this.byOrigin.has(origin)) {
      this.byOrigin.set(
        origin,
        (async () => {
          const r = await this.client.fetchText(origin + '/robots.txt');
          if (r.error || r.status >= 400 || !r.body) return [];
          return parseRobots(r.body, 'affiliate-link-auditor');
        })()
      );
    }
    return this.byOrigin.get(origin);
  }

  async allowed(url) {
    if (this.ignore) return true;
    const u = new URL(url);
    const rules = await this.load(u.origin);
    return robotsAllows(rules, u.pathname + u.search);
  }
}

// -------------------------------------------------------------------- crawl

function stripHash(href) {
  const i = href.indexOf('#');
  return i === -1 ? href : href.slice(0, i);
}

/**
 * Crawl one site (same-origin HTML only, BFS, at most maxPages fetched pages).
 * Returns { pages, internalOrigins, seedError }.
 * page = { url, status, error, links, lines, ok }
 */
async function crawlSite(site, ctx) {
  const { client, robots, options } = ctx;
  const internal = new Set([site.origin]);
  const pages = [];
  const seed = stripHash(site.url);
  const seen = new Set([seed]);
  let level = [seed];
  const skipped = { robots: [] };

  if (!(await robots.allowed(seed))) {
    return { pages, internalOrigins: internal, seedBlocked: true, skipped };
  }

  while (level.length && pages.length < options.maxPages) {
    const batch = level.slice(0, options.maxPages - pages.length);
    const fetched = await mapLimit(batch, options.concurrency, async (url) => {
      const r = await client.fetchPage(url);
      client.remember(url, r);
      return r;
    });
    const next = [];
    for (let i = 0; i < batch.length; i++) {
      const url = batch[i];
      const r = fetched[i];
      if (pages.length === 0 && r.finalUrl) {
        try {
          internal.add(new URL(r.finalUrl).origin); // seed may redirect e.g. to www.
        } catch (_e) {
          /* ignore */
        }
      }
      const page = { url, finalUrl: r.finalUrl, status: r.status, error: r.error, links: [], lines: [], parsed: false, base: url };
      const isHtml = !r.contentType || /html/i.test(r.contentType);
      let finalOrigin = null;
      try {
        finalOrigin = new URL(r.finalUrl).origin;
      } catch (_e) {
        /* ignore */
      }
      if (!r.error && r.status < 400 && isHtml && finalOrigin && internal.has(finalOrigin) && r.body) {
        const baseHref = extractBaseHref(r.body);
        let base = r.finalUrl;
        if (baseHref) {
          try {
            base = new URL(baseHref, r.finalUrl).href;
          } catch (_e) {
            /* ignore */
          }
        }
        page.base = base;
        page.links = extractLinks(r.body);
        page.lines = extractTextLines(r.body);
        page.parsed = true;
        for (const l of page.links) {
          if (l.href === null) continue;
          const h = l.href.trim();
          if (!h || h.startsWith('#')) continue;
          let u;
          try {
            u = new URL(h, base);
          } catch (_e) {
            continue;
          }
          if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !internal.has(u.origin)) continue;
          u.hash = '';
          const href = u.href;
          if (seen.has(href) || SKIP_EXT.test(u.pathname)) continue;
          seen.add(href);
          next.push(href);
        }
      }
      pages.push(page);
    }
    // robots filtering of discovered pages
    const allowed = [];
    for (const u of next) {
      if (await robots.allowed(u)) allowed.push(u);
      else skipped.robots.push(u);
    }
    level = allowed;
  }
  return { pages, internalOrigins: internal, seedBlocked: false, skipped };
}

module.exports = { request, Client, Robots, parseRobots, robotsAllows, crawlSite, mapLimit, errorCode, stripHash };
