// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { csvField, toCsv, score, exceedsThreshold, CSV_COLUMNS } = require('../src/report.js');

// Minimal RFC 4180 parser used to round-trip the CSV output.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else field += ch;
  }
  return rows;
}

test('csvField escapes commas, quotes, newlines', () => {
  assert.equal(csvField('plain'), 'plain');
  assert.equal(csvField('a,b'), '"a,b"');
  assert.equal(csvField('say "hi"'), '"say ""hi"""');
  assert.equal(csvField('line1\nline2'), '"line1\nline2"');
  assert.equal(csvField('Mística Ñandú café'), 'Mística Ñandú café');
  assert.equal(csvField(null), '');
});

test('toCsv round-trips tricky values and supports BOM', () => {
  const tricky = { site: 'Móvil Zona', page: 'https://x.test/?a=1,2', url: 'https://x.test/"q"', text: 'Hola, "mundo"\nñandú café', type: 'BROKEN_LINK', severity: 'error', message_es: 'Enlace roto', message_en: 'Broken' };
  const csv = toCsv([tricky]);
  assert.ok(!csv.startsWith('\uFEFF'));
  const rows = parseCsv(csv);
  assert.deepEqual(rows[0], CSV_COLUMNS);
  assert.deepEqual(rows[1], CSV_COLUMNS.map((c) => tricky[c]));
  assert.ok(toCsv([tricky], { bom: true }).startsWith('\uFEFF'));
});

test('score and threshold helpers', () => {
  assert.equal(score(0, 0), 100);
  assert.equal(score(1, 2), 84);
  assert.equal(score(50, 50), 0);
  const warn = [{ severity: 'warning' }];
  const err = [{ severity: 'error' }];
  const info = [{ severity: 'info' }];
  assert.equal(exceedsThreshold(warn, 'error'), false);
  assert.equal(exceedsThreshold(warn, 'warning'), true);
  assert.equal(exceedsThreshold(err, 'never'), false);
  assert.equal(exceedsThreshold(err, 'error'), true);
  assert.equal(exceedsThreshold(info, 'warning'), false);
});
