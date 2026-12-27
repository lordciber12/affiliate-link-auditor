// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { compileRules, checkAffiliate, isPlaceholder } = require('../src/affiliate.js');

const rules = compileRules(require('../affiliate-rules.json'));
const types = (url, expected) => checkAffiliate(new URL(url), rules, expected).map((r) => r.type);

test('amazon link without tag => AFFILIATE_TAG_MISSING', () => {
  assert.deepEqual(types('https://www.amazon.com/dp/B000123456'), ['AFFILIATE_TAG_MISSING']);
  assert.deepEqual(types('https://www.amazon.es/dp/B000123456?th=1'), ['AFFILIATE_TAG_MISSING']);
  assert.deepEqual(types('https://amazon.co.uk/dp/B000123456'), ['AFFILIATE_TAG_MISSING']);
});

test('amazon link with empty tag => AFFILIATE_TAG_EMPTY', () => {
  assert.deepEqual(types('https://www.amazon.com/dp/B0?tag='), ['AFFILIATE_TAG_EMPTY']);
  assert.deepEqual(types('https://www.amazon.com/dp/B0?tag=%20'), ['AFFILIATE_TAG_EMPTY']);
});

test('placeholder tags are detected in all documented forms', () => {
  const values = ['TAG', 'YOUR_TAG', 'XXXX', 'tutag-20', 'undefined', 'null', 'changeme', '{{TAG}}', '{AFFILIATE_TAG}', '%7BTAG%7D', '%7B%7Btag%7D%7D', '${TAG}'];
  for (const v of values) {
    assert.deepEqual(types('https://www.amazon.com/dp/B0?tag=' + v), ['AFFILIATE_TAG_PLACEHOLDER'], v);
  }
  assert.equal(isPlaceholder('mytag-20', rules), false);
});

test('correct tag produces no finding', () => {
  assert.deepEqual(types('https://www.amazon.com/dp/B0?tag=mytag-20'), []);
  assert.deepEqual(types('https://www.amazon.com/dp/B0?tag=mytag-20', { amazon: 'mytag-20' }), []);
});

test('--expected-tag mismatch', () => {
  assert.deepEqual(types('https://www.amazon.com/dp/B0?tag=other-20', { amazon: 'mytag-20' }), ['AFFILIATE_TAG_MISMATCH']);
});

test('amzn.to and a.co short links are not flagged for missing tag', () => {
  assert.deepEqual(types('https://amzn.to/3abcdef'), []);
  assert.deepEqual(types('https://a.co/d/abcdef'), []);
});

test('generic affiliate params: empty / placeholder / ok / absent', () => {
  assert.deepEqual(types('https://shop.example/p?aff_id='), ['AFFILIATE_TAG_EMPTY']);
  assert.deepEqual(types('https://shop.example/p?affiliate=undefined'), ['AFFILIATE_TAG_PLACEHOLDER']);
  assert.deepEqual(types('https://shop.example/p?partner=%7B%7Bid%7D%7D'), ['AFFILIATE_TAG_PLACEHOLDER']);
  assert.deepEqual(types('https://shop.example/p?ref=abc123&subid=x1&clickid=9'), []);
  assert.deepEqual(types('https://shop.example/p'), []);
  assert.deepEqual(types('https://shop.example/p?aff=zzz', { generic: 'abc' }), ['AFFILIATE_TAG_MISMATCH']);
});

test('look-alike hosts are not treated as amazon', () => {
  assert.deepEqual(types('https://amazon.com.evil.example/dp/B0'), []);
  assert.deepEqual(types('https://notamazon.com/dp/B0'), []);
});
