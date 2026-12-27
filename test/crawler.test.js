// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { request, parseRobots, robotsAllows, Client } = require('../src/crawler.js');

function serve(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const server = http.createServer((req, res) => {
      seen.push({ method: req.method, url: req.url, headers: req.headers });
      handler(req, res);
    });
    server.listen(0, '127.0.0.1', () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      resolve({
        base,
        seen,
        close: () => {
          server.closeAllConnections();
          return new Promise((r) => server.close(r));
        },
      });
    });
  });
}

test('request: sends the documented User-Agent, no cookies, only GET/HEAD', async () => {
  const s = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'a=b' });
    res.end('<p>hi</p>');
  });
  try {
    const c = new Client({ timeout: 2000, delay: 0 });
    await c.fetchPage(s.base + '/');
    await c.fetchPage(s.base + '/'); // a second request must not carry the cookie
    await c.checkUrl(s.base + '/x');
    assert.match(s.seen[0].headers['user-agent'], /^affiliate-link-auditor\/1\.0\.0 \(\+https:\/\/github\.com\/lordciber12\/affiliate-link-auditor\)$/);
    for (const r of s.seen) {
      assert.ok(['GET', 'HEAD'].includes(r.method));
      assert.equal(r.headers.cookie, undefined);
      assert.equal(r.headers.authorization, undefined);
    }
  } finally {
    await s.close();
  }
});

test('request: body is capped', async () => {
  const s = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.write('x'.repeat(5000));
    res.write('y'.repeat(5000));
    res.end();
  });
  try {
    const r = await request(s.base + '/', { wantBody: true, maxBytes: 4096, timeout: 2000 });
    assert.equal(r.status, 200);
    assert.equal(r.truncated, true);
    assert.equal(r.body.length, 4096);
  } finally {
    await s.close();
  }
});

test('request: follows exactly up to 5 redirects', async () => {
  const chain = await serve((req, res) => {
    const n = Number(req.url.slice(1)) || 0;
    if (n < 5) {
      res.writeHead(302, { location: '/' + (n + 1) });
      return res.end();
    }
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('done');
  });
  const loop = await serve((req, res) => {
    res.writeHead(302, { location: req.url + 'a' });
    res.end();
  });
  try {
    const ok = await request(chain.base + '/0', { wantBody: true, timeout: 2000 });
    assert.equal(ok.status, 200);
    assert.equal(ok.redirects, 5);
    const r = await request(loop.base + '/a', { timeout: 2000 });
    assert.equal(r.error, 'TOO_MANY_REDIRECTS');
    assert.equal(loop.seen.length, 6);
  } finally {
    await chain.close();
    await loop.close();
  }
});

test('request: refuses non-http(s) protocols and reports connection errors', async () => {
  assert.equal((await request('file:///etc/passwd', { timeout: 500 })).error, 'UNSUPPORTED_PROTOCOL');
  assert.equal((await request('ftp://example.invalid/', { timeout: 500 })).error, 'UNSUPPORTED_PROTOCOL');
  const r = await request('http://127.0.0.1:1/', { timeout: 1000 });
  assert.ok(r.error);
  assert.equal(r.status, 0);
});

test('request: timeout is reported as TIMEOUT', async () => {
  const s = await serve(() => {});
  try {
    const r = await request(s.base + '/', { timeout: 200 });
    assert.equal(r.error, 'TIMEOUT');
  } finally {
    await s.close();
  }
});

test('Client.checkUrl: HEAD then GET fallback; results are cached', async () => {
  const s = await serve((req, res) => {
    if (req.method === 'HEAD') {
      res.writeHead(405);
      return res.end();
    }
    res.writeHead(200);
    return res.end('ok');
  });
  try {
    const c = new Client({ timeout: 2000, delay: 0 });
    const a = await c.checkUrl(s.base + '/z');
    const b = await c.checkUrl(s.base + '/z');
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.deepEqual(s.seen.map((r) => r.method), ['HEAD', 'GET']);
  } finally {
    await s.close();
  }
});

test('Client: per-host delay spaces requests', async () => {
  const s = await serve((req, res) => {
    res.writeHead(200);
    res.end();
  });
  try {
    const c = new Client({ timeout: 2000, delay: 120 });
    const t0 = Date.now();
    await Promise.all([c.checkUrl(s.base + '/1'), c.checkUrl(s.base + '/2'), c.checkUrl(s.base + '/3')]);
    assert.ok(Date.now() - t0 >= 200, 'elapsed ' + (Date.now() - t0));
  } finally {
    await s.close();
  }
});

test('robots.txt parsing: groups, allow/disallow precedence, wildcards', () => {
  const rules = parseRobots(
    'User-agent: otherbot\nDisallow: /\n\nUser-agent: *\nDisallow: /private/\nAllow: /private/open\nDisallow: /*.pdf$\nDisallow:\n',
    'affiliate-link-auditor'
  );
  assert.equal(robotsAllows(rules, '/'), true);
  assert.equal(robotsAllows(rules, '/private/a'), false);
  assert.equal(robotsAllows(rules, '/private/open/x'), true);
  assert.equal(robotsAllows(rules, '/doc.pdf'), false);
  assert.equal(robotsAllows(rules, '/doc.pdf?x=1'), true);
  const specific = parseRobots('User-agent: affiliate-link-auditor\nDisallow: /nope\n\nUser-agent: *\nDisallow: /\n', 'affiliate-link-auditor');
  assert.equal(robotsAllows(specific, '/'), true);
  assert.equal(robotsAllows(specific, '/nope'), false);
});
