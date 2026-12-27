// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractLinks, extractTextLines, decodeEntities, extractBaseHref } = require('../src/html.js');

test('extractLinks handles quotes, entities, nested tags and missing href', () => {
  const links = extractLinks(
    '<a href="/a?x=1&amp;y=2">One <b>bold</b></a><A HREF=\'/b\'>Two</A><a href=/c>Three</a><a>none</a><a href="">e</a><a name="top"></a>'
  );
  assert.deepEqual(
    links.map((l) => [l.href, l.text]),
    [['/a?x=1&y=2', 'One bold'], ['/b', 'Two'], ['/c', 'Three'], [null, 'none'], ['', 'e'], [null, '']]
  );
});

test('extractLinks ignores comments, scripts and styles, and tolerates broken markup', () => {
  const links = extractLinks('<!-- <a href="/no"> --><script>var s="<a href=/no2>"</script><style>a{}</style><a href="/yes">y<a href="/yes2">z');
  assert.deepEqual(links.map((l) => l.href), ['/yes', '/yes2']);
  assert.doesNotThrow(() => extractLinks('<a href="unterminated'));
  assert.doesNotThrow(() => extractLinks('<<<>>> <a <a href'));
});

test('image-only links use the alt text', () => {
  assert.equal(extractLinks('<a href="/x"><img src="a.png" alt="Logo ñ"></a>')[0].text, 'Logo ñ');
});

test('extractTextLines splits on block elements', () => {
  const lines = extractTextLines('<ul><li><a href="/x">Libros</a> Próximamente</li><li>Otro</li></ul><p>A<br>B</p>');
  assert.deepEqual(lines, ['Libros Próximamente', 'Otro', 'A', 'B']);
});

test('decodeEntities and base href', () => {
  assert.equal(decodeEntities('Caf&eacute; &#233; &#xE9; &amp; &unknown;'), 'Café é é & &unknown;');
  assert.equal(extractBaseHref('<base href="https://x.test/dir/">'), 'https://x.test/dir/');
});
