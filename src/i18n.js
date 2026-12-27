// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in LICENSE. Unauthorized copying or redistribution is prohibited. See LICENSE.
'use strict';

const LANGS = ['es', 'en'];

// Finding messages: type -> lang -> (params) => string
const FINDING_MESSAGES = {
  BROKEN_LINK: {
    es: (p) => 'Enlace roto: ' + (p.status ? 'respuesta HTTP ' + p.status : 'error de red (' + p.error + ')') + '.',
    en: (p) => 'Broken link: ' + (p.status ? 'HTTP status ' + p.status : 'network error (' + p.error + ')') + '.',
  },
  UNVERIFIED_LINK: {
    es: (p) => 'No se pudo verificar el enlace externo (HTTP ' + p.status + '); la tienda probablemente bloquea bots. Revísalo manualmente.',
    en: (p) => 'Could not verify external link (HTTP ' + p.status + '); the store probably blocks bots. Check it manually.',
  },
  EMPTY_LINK: {
    es: () => 'Enlace vacío: el atributo href falta, está vacío, es "#" o "javascript:void(0)".',
    en: () => 'Empty link: href is missing, empty, "#" or "javascript:void(0)".',
  },
  AFFILIATE_TAG_MISSING: {
    es: (p) => 'Falta el parámetro de afiliado "' + p.param + '" en un enlace de afiliado (programa: ' + p.program + ').',
    en: (p) => 'Missing affiliate parameter "' + p.param + '" on an affiliate link (program: ' + p.program + ').',
  },
  AFFILIATE_TAG_EMPTY: {
    es: (p) => 'El parámetro de afiliado "' + p.param + '" está vacío.',
    en: (p) => 'The affiliate parameter "' + p.param + '" is empty.',
  },
  AFFILIATE_TAG_PLACEHOLDER: {
    es: (p) => 'El parámetro de afiliado "' + p.param + '" contiene un valor de ejemplo/plantilla: "' + p.value + '".',
    en: (p) => 'The affiliate parameter "' + p.param + '" holds a placeholder/template value: "' + p.value + '".',
  },
  AFFILIATE_TAG_MISMATCH: {
    es: (p) => 'El parámetro "' + p.param + '" vale "' + p.value + '" pero se esperaba "' + p.expected + '".',
    en: (p) => 'The "' + p.param + '" parameter is "' + p.value + '" but "' + p.expected + '" was expected.',
  },
  CROSS_SITE_LINK: {
    es: (p) => 'Enlace entre sitios hermanos: ' + p.from + ' → ' + p.to + '.',
    en: (p) => 'Cross-site link between sister sites: ' + p.from + ' → ' + p.to + '.',
  },
  SISTER_SITE_MISSING: {
    es: (p) => p.from + ' no enlaza al sitio hermano ' + p.to + ' en ninguna página auditada.',
    en: (p) => p.from + ' does not link to sister site ' + p.to + ' on any audited page.',
  },
  SISTER_PLACEHOLDER: {
    es: (p) => 'El sitio hermano ' + p.to + ' aparece como "Próximamente" / "Coming soon" en lugar de un enlace.',
    en: (p) => 'Sister site ' + p.to + ' is shown as "Próximamente" / "Coming soon" instead of a link.',
  },
  PAGE_ERROR: {
    es: (p) => 'No se pudo auditar la página: ' + p.reason + '.',
    en: (p) => 'The page could not be audited: ' + p.reason + '.',
  },
};

const PAGE_REASONS = {
  robots: { es: 'bloqueada por robots.txt (usa --ignore-robots si eres el dueño)', en: 'blocked by robots.txt (use --ignore-robots if you own the site)' },
  http: { es: (p) => 'HTTP ' + p.status, en: (p) => 'HTTP ' + p.status },
  net: { es: (p) => 'error de red (' + p.error + ')', en: (p) => 'network error (' + p.error + ')' },
};

function pageReason(lang, kind, params) {
  const r = PAGE_REASONS[kind][lang];
  return typeof r === 'function' ? r(params || {}) : r;
}

function findingMessage(type, lang, params) {
  const m = FINDING_MESSAGES[type];
  if (!m) return type;
  return m[lang](params || {});
}

// UI strings
const UI = {
  es: {
    title: 'Auditoría de enlaces de afiliado',
    auditing: 'Auditando',
    pages: 'páginas',
    links: 'enlaces',
    errors: 'errores',
    warnings: 'avisos',
    info: 'info',
    score: 'puntuación',
    site: 'Sitio',
    findings: 'Hallazgos',
    no_findings: 'Sin hallazgos.',
    matrix: 'Matriz de enlaces entre sitios (origen → destino)',
    totals: 'Total',
    csv_written: 'CSV escrito en',
    json_written: 'JSON escrito en',
    dry_run_title: 'Simulación (--dry-run): no se realizará ninguna petición de red.',
    dry_run_sites: 'Sitios que se auditarían',
    dry_run_no_files: 'Simulación: no se escriben archivos CSV/JSON.',
    verdict_fail: 'Resultado: hay hallazgos que alcanzan el umbral (--fail-on) → código de salida 1.',
    verdict_ok: 'Resultado: sin hallazgos en el umbral (--fail-on) → código de salida 0.',
    err_prefix: 'Error de uso',
    see_help: 'Usa --help para ver la ayuda.',
    err_unknown_option: (p) => 'Opción desconocida: ' + p.flag,
    err_missing_value: (p) => 'Falta el valor de ' + p.flag,
    err_flag_no_value: (p) => p.flag + ' no admite valor',
    err_bad_number: (p) => 'Valor numérico no válido para ' + p.flag + ': ' + p.value,
    err_bad_enum: (p) => 'Valor no válido para ' + p.flag + ': ' + p.value + ' (' + p.values + ')',
    err_read_sites: (p) => 'No se pudo leer ' + p.file + ' (' + p.reason + ')',
    err_read_rules: (p) => 'No se pudo leer ' + p.file + ' (' + p.reason + ')',
    err_bad_json: (p) => 'JSON no válido en ' + p.file + ': ' + p.reason,
    err_sites_format: (p) => 'Formato no válido en ' + p.file + ' (se espera {"Nombre": "https://..."})',
    err_sites_empty: (p) => 'No hay sitios en ' + p.file,
    err_bad_site: (p) => 'Sitio no válido en ' + p.file + ': ' + p.name + ' → ' + p.url + ' (solo http/https)',
    err_bad_url: (p) => 'URL no válida (solo http/https): ' + p.value,
    err_rules_format: (p) => 'Formato de reglas no válido en ' + p.file,
    err_bad_expected_tag: (p) => 'Formato de --expected-tag no válido: ' + p.value + ' (use programa=valor)',
    err_write: (p) => 'No se pudo escribir ' + p.file + ' (' + p.reason + ')',
    sev: { error: 'ERROR', warning: 'AVISO', info: 'INFO' },
  },
  en: {
    title: 'Affiliate link audit',
    auditing: 'Auditing',
    pages: 'pages',
    links: 'links',
    errors: 'errors',
    warnings: 'warnings',
    info: 'info',
    score: 'score',
    site: 'Site',
    findings: 'Findings',
    no_findings: 'No findings.',
    matrix: 'Cross-site link matrix (from → to)',
    totals: 'Total',
    csv_written: 'CSV written to',
    json_written: 'JSON written to',
    dry_run_title: 'Dry run (--dry-run): no network requests will be made.',
    dry_run_sites: 'Sites that would be audited',
    dry_run_no_files: 'Dry run: no CSV/JSON files are written.',
    verdict_fail: 'Result: findings reach the --fail-on threshold → exit code 1.',
    verdict_ok: 'Result: no findings at the --fail-on threshold → exit code 0.',
    err_prefix: 'Usage error',
    see_help: 'Use --help for help.',
    err_unknown_option: (p) => 'Unknown option: ' + p.flag,
    err_missing_value: (p) => 'Missing value for ' + p.flag,
    err_flag_no_value: (p) => p.flag + ' does not take a value',
    err_bad_number: (p) => 'Invalid numeric value for ' + p.flag + ': ' + p.value,
    err_bad_enum: (p) => 'Invalid value for ' + p.flag + ': ' + p.value + ' (' + p.values + ')',
    err_read_sites: (p) => 'Could not read ' + p.file + ' (' + p.reason + ')',
    err_read_rules: (p) => 'Could not read ' + p.file + ' (' + p.reason + ')',
    err_bad_json: (p) => 'Invalid JSON in ' + p.file + ': ' + p.reason,
    err_sites_format: (p) => 'Invalid format in ' + p.file + ' (expected {"Name": "https://..."})',
    err_sites_empty: (p) => 'No sites in ' + p.file,
    err_bad_site: (p) => 'Invalid site in ' + p.file + ': ' + p.name + ' → ' + p.url + ' (http/https only)',
    err_bad_url: (p) => 'Invalid URL (http/https only): ' + p.value,
    err_rules_format: (p) => 'Invalid rules format in ' + p.file,
    err_bad_expected_tag: (p) => 'Invalid --expected-tag format: ' + p.value + ' (use program=value)',
    err_write: (p) => 'Could not write ' + p.file + ' (' + p.reason + ')',
    sev: { error: 'ERROR', warning: 'WARNING', info: 'INFO' },
  },
};

function t(lang, key, params) {
  const table = UI[lang] || UI.es;
  const v = table[key];
  if (typeof v === 'function') return v(params || {});
  return v === undefined ? key : v;
}

function helpText(version, copyright) {
  return [
    'affiliate-link-auditor ' + version,
    copyright,
    '',
    '── ESPAÑOL ──────────────────────────────────────────────',
    'Auditor GRATUITO y de SOLO LECTURA (solo GET/HEAD) de sitios de afiliados:',
    'enlaces rotos, etiquetas de afiliado ausentes/vacías/de ejemplo y enlaces entre sitios.',
    '',
    'Uso: affiliate-link-auditor [opciones]   (alias: ala)',
    '',
    '  --sites <archivo.json>   Archivo {"Nombre": "https://..."} (por defecto: sites.json incluido)',
    '  --url <url>              Sitio adicional a auditar (repetible)',
    '  --max-pages <n>          Máximo de páginas por sitio (25)',
    '  --concurrency <n>        Peticiones simultáneas (4)',
    '  --timeout <ms>           Tiempo límite por petición (10000)',
    '  --delay <ms>             Pausa mínima por host entre peticiones (150)',
    '  --ignore-robots          No respetar robots.txt (solo en sitios propios)',
    '  --expected-tag <p=valor> Etiqueta esperada, p. ej. amazon=mitag-20 (repetible)',
    '  --rules <archivo.json>   Reglas de afiliado alternativas',
    '  --lang es|en             Idioma de la salida (es)',
    '  --csv <archivo>          Exportar CSV;  --bom añade BOM UTF-8 (para Excel)',
    '  --json <archivo>         Exportar JSON',
    '  --quiet                  Salida mínima',
    '  --no-color               Sin colores (solo hay color en una terminal TTY)',
    '  --fail-on error|warning|never   Umbral para código de salida 1 (error)',
    '  --dry-run                Mostrar el plan sin ninguna petición de red',
    '  -h, --help   -v, --version',
    '',
    'Códigos de salida: 0 correcto · 1 hallazgos en el umbral · 2 error de uso/configuración',
    '',
    '── ENGLISH ──────────────────────────────────────────────',
    'FREE, READ-ONLY (GET/HEAD only) auditor for affiliate websites:',
    'broken links, missing/empty/placeholder affiliate tags and cross-site links.',
    '',
    'Usage: affiliate-link-auditor [options]   (alias: ala)',
    '',
    '  --sites <file.json>      File {"Name": "https://..."} (default: bundled sites.json)',
    '  --url <url>              Extra site to audit (repeatable)',
    '  --max-pages <n>          Max pages per site (25)',
    '  --concurrency <n>        Parallel requests (4)',
    '  --timeout <ms>           Per-request timeout (10000)',
    '  --delay <ms>             Minimum pause per host between requests (150)',
    '  --ignore-robots          Do not respect robots.txt (only for sites you own)',
    '  --expected-tag <p=value> Expected tag, e.g. amazon=mytag-20 (repeatable)',
    '  --rules <file.json>      Alternative affiliate rules',
    '  --lang es|en             Output language (es)',
    '  --csv <file>             Export CSV;  --bom adds a UTF-8 BOM (for Excel)',
    '  --json <file>            Export JSON',
    '  --quiet                  Minimal output',
    '  --no-color               No colors (color is only used on a TTY)',
    '  --fail-on error|warning|never   Threshold for exit code 1 (error)',
    '  --dry-run                Print the plan with zero network requests',
    '  -h, --help   -v, --version',
    '',
    'Exit codes: 0 ok · 1 findings at threshold · 2 usage/config error',
    '',
    'Only audit sites you own or have permission to audit. See USAGE_POLICY.md.',
    '',
  ].join('\n');
}

function versionText(version, copyright) {
  return 'affiliate-link-auditor ' + version + '\n' + copyright + '\n';
}

module.exports = { LANGS, FINDING_MESSAGES, findingMessage, pageReason, t, helpText, versionText };
