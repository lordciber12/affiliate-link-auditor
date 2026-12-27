// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

// Tolerant, dependency-free HTML helpers. They never throw on malformed input.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  copy: '©', reg: '®', trade: '™', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»',
};

function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      try {
        return String.fromCodePoint(code);
      } catch (_e) {
        return m;
      }
    }
    return Object.prototype.hasOwnProperty.call(NAMED, body) ? NAMED[body] : m;
  });
}

function stripNonContent(html) {
  return String(html)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/<script\b[\s\S]*?(?:<\/script\s*>|$)/gi, ' ')
    .replace(/<style\b[\s\S]*?(?:<\/style\s*>|$)/gi, ' ');
}

const ATTR_RE = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parseAttrs(str) {
  const attrs = {};
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(str)) !== null) {
    const name = m[1].toLowerCase();
    if (Object.prototype.hasOwnProperty.call(attrs, name)) continue;
    const v = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
    attrs[name] = decodeEntities(v);
  }
  return attrs;
}

function collapse(s) {
  return s.replace(/\s+/g, ' ').trim();
}

function innerText(fragment) {
  const withAlt = fragment.replace(/<img\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi, (_m, a) => {
    const alt = parseAttrs(a).alt;
    return alt ? ' ' + alt + ' ' : ' ';
  });
  return collapse(decodeEntities(withAlt.replace(/<[^>]*>/g, ' ')));
}

const A_OPEN = /<a(?=[\s>\/])((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;

/**
 * Extract anchors. Returns [{ href: string|null, text, name }].
 * href is null when the attribute is missing.
 */
function extractLinks(html) {
  const clean = stripNonContent(html);
  const opens = [];
  let m;
  A_OPEN.lastIndex = 0;
  while ((m = A_OPEN.exec(clean)) !== null) {
    opens.push({ start: m.index, end: m.index + m[0].length, attrs: m[1] });
  }
  const links = [];
  for (let i = 0; i < opens.length; i++) {
    const o = opens[i];
    const limit = i + 1 < opens.length ? opens[i + 1].start : clean.length;
    const rest = clean.slice(o.end, limit);
    const close = rest.search(/<\/a\s*>/i);
    const inner = close >= 0 ? rest.slice(0, close) : rest;
    const attrs = parseAttrs(o.attrs);
    links.push({
      href: Object.prototype.hasOwnProperty.call(attrs, 'href') ? attrs.href : null,
      text: innerText(inner).slice(0, 200),
      name: attrs.name || attrs.id || '',
    });
  }
  return links;
}

function extractBaseHref(html) {
  const m = /<base(?=[\s>\/])((?:"[^"]*"|'[^']*'|[^'">])*)>/i.exec(stripNonContent(html));
  if (!m) return null;
  const a = parseAttrs(m[1]);
  return a.href || null;
}

const BLOCK_TAGS =
  'address|article|aside|blockquote|br|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul|title';
const BLOCK_RE = new RegExp('</?(?:' + BLOCK_TAGS + ')(?=[\\s>/])(?:"[^"]*"|\'[^\']*\'|[^\'">])*>', 'gi');

/** Visible text split into lines at block-level boundaries. */
function extractTextLines(html) {
  const clean = stripNonContent(html).replace(BLOCK_RE, '\n');
  const withAlt = clean.replace(/<img\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi, (_m, a) => ' ' + (parseAttrs(a).alt || '') + ' ');
  return decodeEntities(withAlt.replace(/<[^>]*>/g, ' '))
    .split(/\n+/)
    .map(collapse)
    .filter(Boolean);
}

module.exports = { decodeEntities, parseAttrs, extractLinks, extractBaseHref, extractTextLines, stripNonContent };
