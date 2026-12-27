#!/usr/bin/env node
// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Run the minified single-file build (dist/) when present; otherwise the readable sources (src/).
// Set ALA_USE_SRC=1 to force the sources.
const DIST = path.join(__dirname, '..', 'dist', 'affiliate-link-auditor.min.js');
const useDist = !process.env.ALA_USE_SRC && fs.existsSync(DIST);
const { run } = useDist ? require(DIST) : require('../src/cli.js');

run(process.argv.slice(2), {
  stdout: process.stdout,
  stderr: process.stderr,
  env: process.env,
}).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    process.stderr.write('Fatal: ' + (err && err.message ? err.message : String(err)) + '\n');
    process.exitCode = 2;
  }
);
