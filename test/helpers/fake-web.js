// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

// Local fake web used by the test-suite: three sister sites, a store, a clean site and a
// warnings-only site. Nothing here touches the internet.

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('../../src/cli.js');

function listen(handler, host) {
  return new Promise((resolve) => {
    const log = [];
    const server = http.createServer((req, res) => {
      log.push({ method: req.method, path: req.url, headers: req.headers });
      handler(req, res, log);
    });
    server.listen(0, host, () => resolve({ server, log, port: server.address().port, host }));
  });
}

const page = (body, title) => '<!doctype html><html><head><title>' + (title || 't') + '</title></head><body>' + body + '</body></html>';
const send = (res, status, body, type) => {
  res.writeHead(status, { 'content-type': type || 'text/html; charset=utf-8' });
  res.end(body);
};

async function createFakeWeb() {
  const web = {};
  const counters = { flaky: 0, flaky2: 0 };

  const alpha = await listen((req, res) => {
    const p = req.url.split('?')[0];
    const B = web.beta.base;
    const C = web.gamma.base;
    const S = web.store.base;
    switch (p) {
      case '/robots.txt':
        return send(res, 200, 'User-agent: *\nDisallow: /private/\n', 'text/plain');
      case '/':
        return send(
          res,
          200,
          page(
            '<a href="/about">About</a><a href="/products">Products</a><a href="/missing">Gone page</a>' +
              '<a href="/hang">Slow page</a><a href="">Empty</a><a href="#">Hash</a>' +
              '<a href="javascript:void(0)">Void</a><a>No href</a><a href="/private/secret">Secret</a>' +
              '<a href="/redir">Redirect</a><a href="/nohead">No HEAD</a><a href="/flaky">Flaky</a>' +
              '<a href="/loop">Loop</a><a href="ftp://example.invalid/x">FTP</a>' +
              '<a href="' + B + '/">Beta Site</a><a href="' + C + '/">Gamma Site</a>' +
              '<a name="anchor"></a><a href="#section">Jump</a>'
          )
        );
      case '/about':
        return send(res, 200, page('<h1>About</h1><a href="/">Home</a>'));
      case '/products':
        return send(
          res,
          200,
          page(
            '<a href="' + S + '/p/good?tag=mytag-20">Good</a>' +
              '<a href="' + S + '/p/notag">No tag</a>' +
              '<a href="' + S + '/p/emptytag?tag=">Empty tag</a>' +
              '<a href="' + S + '/p/placeholder?tag=YOUR_TAG">Placeholder</a>' +
              '<a href="' + S + '/p/template?tag={{TAG}}">Template</a>' +
              '<a href="' + S + '/p/mismatch?tag=other-20">Mismatch</a>' +
              '<a href="' + S + '/p/forbidden?tag=mytag-20">Forbidden</a>' +
              '<a href="' + S + '/p/gone?tag=mytag-20">Gone</a>' +
              '<a href="' + S + '/p/flaky2?tag=mytag-20">Flaky twice</a>'
          )
        );
      case '/redir':
        res.writeHead(302, { location: '/about' });
        return res.end();
      case '/loop':
        res.writeHead(302, { location: '/loop' });
        return res.end();
      case '/nohead':
        if (req.method === 'HEAD') return send(res, 405, '');
        return send(res, 200, page('ok'));
      case '/flaky':
        if (counters.flaky++ === 0) return req.socket.destroy();
        return send(res, 200, page('ok'));
      case '/hang':
        return undefined; // never answers
      case '/private/secret':
        return send(res, 200, page('<a href="/private/deeper">secret</a>'));
      case '/private/deeper':
        return send(res, 200, page('deeper'));
      default:
        return send(res, 404, page('not found'));
    }
  }, '127.0.0.1');

  const beta = await listen((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/') {
      return send(
        res,
        200,
        page('<ul><li><a href="' + web.alpha.base + '/">Alpha Site</a></li><li>Gamma Site <span>Próximamente</span></li></ul><a href="/b1">More</a>')
      );
    }
    if (p === '/b1') return send(res, 200, page('<p>Gamma Site - Coming soon</p>'));
    return send(res, 404, page('nf'));
  }, '127.0.0.1');

  const gamma = await listen((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/') {
      let links = '';
      for (let i = 1; i <= 9; i++) links += '<a href="/c' + i + '">Page ' + i + '</a>';
      links += '<a href="/gone-c">Tienda, "oferta" ñandú café</a>';
      return send(res, 200, page(links));
    }
    if (/^\/c\d$/.test(p)) return send(res, 200, page('<p>page ' + p + '</p>'));
    return send(res, 404, page('nf'));
  }, '127.0.0.1');

  const store = await listen((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/p/forbidden') return send(res, 403, 'blocked');
    if (p === '/p/gone') return send(res, 404, 'gone');
    if (p === '/p/flaky2' && counters.flaky2++ < 2) return req.socket.destroy(); // HEAD + GET fail, retry succeeds
    return send(res, 200, page('product'));
  }, 'localhost');

  const clean = await listen((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/') return send(res, 200, page('<a href="/ok">Fine</a><a href="' + web.store.base + '/p/good?tag=mytag-20">Buy</a>'));
    if (p === '/ok') return send(res, 200, page('ok'));
    return send(res, 404, page('nf'));
  }, '127.0.0.1');

  const warn = await listen((req, res) => {
    if (req.url.split('?')[0] === '/') return send(res, 200, page('<a href="#">Nothing</a>'));
    return send(res, 404, page('nf'));
  }, '127.0.0.1');

  Object.assign(web, { alpha, beta, gamma, store, clean, warn });
  for (const s of Object.values(web)) s.base = 'http://' + s.host + ':' + s.port;

  web.tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ala-test-'));
  web.sitesFile = path.join(web.tmp, 'sites.json');
  fs.writeFileSync(
    web.sitesFile,
    JSON.stringify({ 'Alpha Site': web.alpha.base + '/', 'Beta Site': web.beta.base + '/', 'Gamma Site': web.gamma.base + '/' })
  );
  web.rulesFile = path.join(web.tmp, 'rules.json');
  const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'affiliate-rules.json'), 'utf8'));
  rules.programs = [{ id: 'amazon', hostPattern: '^localhost$', param: 'tag', required: true }];
  fs.writeFileSync(web.rulesFile, JSON.stringify(rules));

  web.totalRequests = () => [alpha, beta, gamma, store, clean, warn].reduce((n, s) => n + s.log.length, 0);
  web.close = async () => {
    for (const s of [alpha, beta, gamma, store, clean, warn]) {
      s.server.closeAllConnections();
      await new Promise((r) => s.server.close(r));
    }
    fs.rmSync(web.tmp, { recursive: true, force: true });
  };
  return web;
}

/** Run the CLI in-process with captured output. */
async function runCli(args, opts) {
  let out = '';
  let err = '';
  const o = opts || {};
  const code = await run(args, {
    stdout: { write: (s) => ((out += s), true), isTTY: !!o.tty },
    stderr: { write: (s) => ((err += s), true), isTTY: false },
    env: o.env || {},
  });
  return { code, out, err };
}

module.exports = { createFakeWeb, runCli };
