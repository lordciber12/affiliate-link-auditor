// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

// Build script: bundles src/ into ONE minified file, dist/affiliate-link-auditor.min.js.
//
//   node scripts/build.js              minified bundle (identifiers mangled)
//   node scripts/build.js --obfuscate  additionally applies light javascript-obfuscator
//                                      (string array + identifier renaming only)
//
// The bundle inlines package.json (version). sites.json and affiliate-rules.json are read at
// run time relative to the package root (dist/ sits one level below it, exactly like src/), so
// they stay editable and the tool works from any working directory.
//
// Only the distributed dist build is minified/obfuscated; src/ stays readable.
// Minification/obfuscation makes analysis harder but offers no absolute protection.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ENTRY = path.join(ROOT, 'src', 'cli.js');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(OUT_DIR, 'affiliate-link-auditor.min.js');

const BANNER =
  '// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. ' +
  'Unauthorized copying or redistribution is prohibited. See LICENSE.';

function bundle() {
  const esbuild = require('esbuild');
  const result = esbuild.buildSync({
    entryPoints: [ENTRY],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    minify: true, // whitespace + identifiers (mangled) + syntax
    charset: 'utf8', // keep "©", "→" and accents literal
    legalComments: 'none',
    banner: { js: BANNER },
    logLevel: 'silent',
  });
  return result.outputFiles[0].text;
}

function obfuscate(code) {
  const JavaScriptObfuscator = require('javascript-obfuscator');
  const body = code.replace(BANNER + '\n', '');
  const out = JavaScriptObfuscator.obfuscate(body, {
    target: 'node',
    seed: 20260101, // deterministic output
    compact: true,
    // light profile: string array + identifier renaming only
    stringArray: true,
    stringArrayThreshold: 0.75,
    stringArrayEncoding: [],
    stringArrayRotate: true,
    stringArrayShuffle: true,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    renameProperties: false,
    // explicitly off: nothing hostile to users or debuggers
    selfDefending: false,
    debugProtection: false,
    debugProtectionInterval: 0,
    disableConsoleOutput: false,
    controlFlowFlattening: false,
    deadCodeInjection: false,
    transformObjectKeys: false,
    splitStrings: false,
    numbersToExpressions: false,
    simplify: true,
    unicodeEscapeSequence: false,
    sourceMap: false,
  });
  return BANNER + '\n' + out.getObfuscatedCode();
}

function build(opts) {
  const o = opts || {};
  let code = bundle();
  if (o.obfuscate) code = obfuscate(code);
  if (!code.startsWith(BANNER)) throw new Error('banner missing from bundle');
  return code.endsWith('\n') ? code : code + '\n';
}

function main(argv) {
  const code = build({ obfuscate: argv.includes('--obfuscate') });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, code, 'utf8');
  process.stdout.write('built ' + path.relative(ROOT, OUT_FILE) + ' (' + Buffer.byteLength(code) + ' bytes)\n');
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write('build failed: ' + (e && e.message ? e.message : String(e)) + '\n');
    process.exitCode = 1;
  }
}

module.exports = { build, BANNER, OUT_FILE };
