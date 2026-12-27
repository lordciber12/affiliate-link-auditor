#!/usr/bin/env node
// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const { run } = require('../src/cli.js');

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
