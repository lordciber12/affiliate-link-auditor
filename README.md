# affiliate-link-auditor

© 2026 Anthony Atencio / ElementX Corporation. All rights reserved except as granted in [LICENSE](LICENSE). Unauthorized copying or redistribution is prohibited. See LICENSE.

**Código fuente disponible bajo licencia propietaria; no es open source / Source-available under a proprietary license; not open source.**

- [Español](#español)
- [English](#english)

---

# Español

## Qué hace

`affiliate-link-auditor` es una herramienta de línea de comandos **gratuita y de solo lectura** que audita sitios web de afiliados en lote. Para cada sitio rastrea páginas HTML del mismo origen (hasta un máximo configurable) y detecta:

- enlaces rotos (HTTP 4xx/5xx, tiempos de espera, bucles de redirección);
- enlaces externos que no se pueden verificar porque la tienda bloquea bots (aviso, no error);
- enlaces vacíos (`href` ausente, vacío, `#` o `javascript:void(0)`);
- etiquetas de afiliado ausentes, vacías, de ejemplo/plantilla (`YOUR_TAG`, `{{TAG}}`…) o distintas de la esperada;
- enlaces cruzados entre sitios hermanos, sitios hermanos sin enlazar y marcadores «Próximamente» / «Coming soon» en lugar de un enlace.

Solo envía peticiones `GET` y `HEAD`, sin cookies ni credenciales, no ejecuta JavaScript, no tiene telemetría y **no tiene dependencias de ejecución** (solo módulos integrados de Node.js ≥ 18). La salida está en español por defecto y en inglés con `--lang en`.

> Audita únicamente sitios propios o para los que tengas permiso. Ver [USAGE_POLICY.md](USAGE_POLICY.md).

## Instalación

Requisitos: Node.js 18 o superior.

```bash
git clone https://github.com/lordciber12/affiliate-link-auditor.git
cd affiliate-link-auditor
node bin/affiliate-link-auditor.js --help

# opcional: comandos globales «affiliate-link-auditor» y «ala»
npm link
```

`bin/affiliate-link-auditor.js` ejecuta el paquete compilado `dist/affiliate-link-auditor.min.js` (un solo archivo minificado) si existe, y si no, el código legible de `src/`. Con `ALA_USE_SRC=1` se fuerza `src/`. Funciona desde cualquier directorio de trabajo.

## Uso

```bash
# Plan sin ninguna petición de red
node bin/affiliate-link-auditor.js --dry-run

# Los 11 sitios de sites.json, 3 páginas por sitio, exportando CSV
node bin/affiliate-link-auditor.js --max-pages 3 --csv informe.csv --bom

# Un sitio concreto, salida en inglés, JSON, con etiqueta de Amazon esperada
node bin/affiliate-link-auditor.js --url https://example.com --lang en \
  --expected-tag amazon=mitag-20 --json informe.json

# Tu propia lista de sitios; fallar también con avisos (útil en CI)
node bin/affiliate-link-auditor.js --sites mis-sitios.json --fail-on warning --quiet
```

## Opciones

| Opción | Descripción | Por defecto |
|---|---|---|
| `--sites <archivo.json>` | Archivo `{"Nombre": "https://..."}` con los sitios | `sites.json` incluido |
| `--url <url>` | Sitio adicional (repetible) | — |
| `--max-pages <n>` | Máximo de páginas por sitio (1–10000) | `25` |
| `--concurrency <n>` | Peticiones simultáneas (1–64) | `4` |
| `--timeout <ms>` | Tiempo límite por petición | `10000` |
| `--delay <ms>` | Pausa mínima por host entre peticiones | `150` |
| `--ignore-robots` | No respetar `robots.txt` (solo en sitios propios) | respeta |
| `--expected-tag <p=valor>` | Etiqueta esperada, p. ej. `amazon=mitag-20` (repetible) | — |
| `--rules <archivo.json>` | Reglas de afiliado alternativas | `affiliate-rules.json` incluido |
| `--lang es\|en` | Idioma de la salida | `es` |
| `--csv <archivo>` | Exportar CSV | — |
| `--bom` | Añadir BOM UTF-8 al CSV (para Excel) | desactivado |
| `--json <archivo>` | Exportar JSON | — |
| `--quiet` | Salida mínima (solo la línea de totales) | desactivado |
| `--no-color` | Sin colores (solo se usa color en una terminal TTY) | — |
| `--fail-on error\|warning\|never` | Umbral para el código de salida 1 | `error` |
| `--dry-run` | Muestra el plan sin peticiones de red ni archivos | — |
| `-h`, `--help` / `-v`, `--version` | Ayuda / versión | — |

## Tipos de hallazgo

| Tipo | Severidad | Significado |
|---|---|---|
| `BROKEN_LINK` | error | Respuesta HTTP de error, error de red, tiempo agotado o demasiadas redirecciones |
| `UNVERIFIED_LINK` | aviso | Enlace externo con 401/403/429/503/999: la tienda probablemente bloquea bots; revisar a mano |
| `EMPTY_LINK` | aviso | `href` ausente, vacío, `#` o `javascript:void(0)` |
| `AFFILIATE_TAG_MISSING` | error | Enlace de afiliado (p. ej. Amazon) sin el parámetro requerido |
| `AFFILIATE_TAG_EMPTY` | error | El parámetro de afiliado está vacío |
| `AFFILIATE_TAG_PLACEHOLDER` | error | Valor de ejemplo o plantilla (`YOUR_TAG`, `{{TAG}}`…) |
| `AFFILIATE_TAG_MISMATCH` | error | Valor distinto del indicado con `--expected-tag` |
| `CROSS_SITE_LINK` | info | Enlace entre dos sitios auditados |
| `SISTER_SITE_MISSING` | aviso | Un sitio no enlaza a otro sitio hermano en ninguna página auditada |
| `SISTER_PLACEHOLDER` | aviso | «Próximamente» / «Coming soon» en lugar de un enlace a un sitio hermano |
| `PAGE_ERROR` | error (aviso si `robots.txt` bloquea la página inicial) | No se pudo auditar la página inicial |

## Formato de salida

**CSV** (UTF-8, saltos de línea CRLF, campos con comillas cuando hace falta), una fila por hallazgo, columnas:

`site, page, url, text, type, severity, message_es, message_en`

**JSON** (`--json`):

```text
{
  "meta":     { tool, version, generatedAt, copyright, sites: [{name, url}], options },
  "summary":  [ { site, url, pages_crawled, links_checked, errors, warnings, info, score, counts } ],
  "findings": [ { site, page, url, text, type, severity, message_es, message_en } ],
  "matrix":   { sites: [nombres], counts: { origen: { destino: n } } }
}
```

La puntuación de cada sitio es `max(0, 100 − 10·errores − 3·avisos)`.

## Códigos de salida

| Código | Significado |
|---|---|
| `0` | Correcto: sin hallazgos en el umbral `--fail-on` (también `--help`, `--version`, `--dry-run`) |
| `1` | Hay hallazgos que alcanzan el umbral `--fail-on` |
| `2` | Error de uso o de configuración (opción desconocida, archivo ilegible, no se pudo escribir CSV/JSON) |

## Cómo auditar los 11 sitios

`sites.json` incluido contiene los 11 sitios (Fe Viva Store, Rosario y Gracia, Mística Arcana, Libros Cumbre, Relicario Coleccionables, Gentleman Gold, Tech Diario, Byte Central, Móvil Zona, Vital Mente y Casa Éxito, todos bajo `*.polsia.io`). Si algún dominio es distinto, edita `sites.json` (formato `{"Nombre": "https://dominio"}`) o pasa tu propio archivo con `--sites`.

```bash
node bin/affiliate-link-auditor.js                         # 25 páginas por sitio
node bin/affiliate-link-auditor.js --max-pages 3 --csv informe.csv
```

La matriz y los hallazgos entre sitios usan los nombres de `sites.json`; los enlaces entre los 11 sitios se detectan automáticamente.

## Limitaciones

- **No ejecuta JavaScript**: solo analiza el HTML que entrega el servidor; los enlaces generados en el navegador no se ven.
- **Amazon (y otras tiendas) pueden bloquear las comprobaciones** automáticas; esos casos salen como `UNVERIFIED_LINK` (aviso). Los enlaces cortos (`amzn.to`, `a.co`) llevan la etiqueta en el servidor y no se pueden inspeccionar.
- Solo rastrea páginas HTML del mismo origen, hasta `--max-pages`, y lee como máximo 2 MiB por página.
- **Solo lectura**: no envía formularios, no inicia sesión y no modifica nada en los sitios auditados.
- Respeta `robots.txt` salvo que uses `--ignore-robots` (solo en sitios propios).
- La herramienta no valida que una etiqueta de afiliado sea válida o esté activa en el programa; solo comprueba que existe, que no está vacía ni es un marcador, y —si lo pides— que coincide con la esperada.

## Licencia

Código fuente disponible bajo licencia propietaria; **no es open source**. Resumen (no vinculante; mandan los términos completos de [LICENSE](LICENSE)): puedes ejecutar y leer el software gratis para uso personal no comercial y para auditar tus propios sitios, y modificarlo en privado. Sin licencia escrita no puedes redistribuirlo, venderlo, ofrecerlo como servicio, incluirlo en un producto comercial ni quitar los avisos. Para otros usos, ver [LICENSING.md](LICENSING.md). Ver también [NOTICE](NOTICE), [TRADEMARKS.md](TRADEMARKS.md), [USAGE_POLICY.md](USAGE_POLICY.md), [SECURITY.md](SECURITY.md) y [CONTRIBUTING.md](CONTRIBUTING.md).

**Aviso legal:** [TERMS.md](TERMS.md) (términos de uso) · [PRIVACY.md](PRIVACY.md) (privacidad) · [DMCA.md](DMCA.md) (avisos de derechos de autor) · [AUTHORSHIP.md](AUTHORSHIP.md) (registro de autoría) · [COPYRIGHT_HEADERS.md](COPYRIGHT_HEADERS.md) (guía de cabeceras).

«ElementX™» y «ElementX Corporation™» se usan como marcas no registradas (solo ™); no se afirma ningún registro de marca.

### Minificación y ofuscación

La versión distribuida en `dist/` está minificada (un solo archivo, identificadores acortados) y además ofuscada de forma ligera (tabla de cadenas y renombrado de identificadores; sin protección anti-depuración ni auto-defensa). Se aplica **solo** a `dist/`; `src/` sigue siendo legible. Esto dificulta el análisis, pero **no ofrece protección absoluta**: nadie debe considerarlo una medida de seguridad. Para recompilar: `npm ci && npm run build` (`npm run build:min` genera solo la versión minificada).

### Aviso

Los avisos y textos legales de este repositorio son informativos y **no constituyen asesoría legal**.

---

# English

## What it does

`affiliate-link-auditor` is a **free, read-only** command-line tool that audits affiliate websites in batch. For each site it crawls same-origin HTML pages (up to a configurable limit) and reports:

- broken links (HTTP 4xx/5xx, timeouts, redirect loops);
- external links that cannot be verified because the store blocks bots (warning, not error);
- empty links (`href` missing, empty, `#` or `javascript:void(0)`);
- affiliate tags that are missing, empty, placeholders/templates (`YOUR_TAG`, `{{TAG}}`…) or different from the expected one;
- cross-site links between sister sites, sister sites that are not linked, and "Próximamente" / "Coming soon" markers standing in for a link.

It only sends `GET` and `HEAD` requests, with no cookies or credentials, does not execute JavaScript, has no telemetry and **has no runtime dependencies** (only Node.js ≥ 18 built-ins). Output is Spanish by default and English with `--lang en`.

> Only audit sites you own or have permission to audit. See [USAGE_POLICY.md](USAGE_POLICY.md).

## Install

Requires Node.js 18 or newer.

```bash
git clone https://github.com/lordciber12/affiliate-link-auditor.git
cd affiliate-link-auditor
node bin/affiliate-link-auditor.js --help

# optional: global commands "affiliate-link-auditor" and "ala"
npm link
```

`bin/affiliate-link-auditor.js` runs the built bundle `dist/affiliate-link-auditor.min.js` (one minified file) when present, and falls back to the readable sources in `src/` otherwise. Set `ALA_USE_SRC=1` to force `src/`. It works from any working directory.

## Usage

```bash
# Plan only, zero network requests
node bin/affiliate-link-auditor.js --dry-run

# The 11 sites in sites.json, 3 pages per site, CSV export
node bin/affiliate-link-auditor.js --max-pages 3 --csv report.csv --bom

# One site, English output, JSON, with an expected Amazon tag
node bin/affiliate-link-auditor.js --url https://example.com --lang en \
  --expected-tag amazon=mytag-20 --json report.json

# Your own site list; also fail on warnings (handy in CI)
node bin/affiliate-link-auditor.js --sites my-sites.json --fail-on warning --quiet
```

## Options

| Option | Description | Default |
|---|---|---|
| `--sites <file.json>` | File `{"Name": "https://..."}` listing the sites | bundled `sites.json` |
| `--url <url>` | Extra site (repeatable) | — |
| `--max-pages <n>` | Max pages per site (1–10000) | `25` |
| `--concurrency <n>` | Parallel requests (1–64) | `4` |
| `--timeout <ms>` | Per-request timeout | `10000` |
| `--delay <ms>` | Minimum pause per host between requests | `150` |
| `--ignore-robots` | Do not respect `robots.txt` (only for sites you own) | respects it |
| `--expected-tag <p=value>` | Expected tag, e.g. `amazon=mytag-20` (repeatable) | — |
| `--rules <file.json>` | Alternative affiliate rules | bundled `affiliate-rules.json` |
| `--lang es\|en` | Output language | `es` |
| `--csv <file>` | Export CSV | — |
| `--bom` | Add a UTF-8 BOM to the CSV (for Excel) | off |
| `--json <file>` | Export JSON | — |
| `--quiet` | Minimal output (totals line only) | off |
| `--no-color` | No colors (color is only used on a TTY) | — |
| `--fail-on error\|warning\|never` | Threshold for exit code 1 | `error` |
| `--dry-run` | Print the plan with no network requests and no files | — |
| `-h`, `--help` / `-v`, `--version` | Help / version | — |

## Finding types

| Type | Severity | Meaning |
|---|---|---|
| `BROKEN_LINK` | error | HTTP error response, network error, timeout or too many redirects |
| `UNVERIFIED_LINK` | warning | External link answering 401/403/429/503/999: the store probably blocks bots; check manually |
| `EMPTY_LINK` | warning | `href` missing, empty, `#` or `javascript:void(0)` |
| `AFFILIATE_TAG_MISSING` | error | Affiliate link (e.g. Amazon) without the required parameter |
| `AFFILIATE_TAG_EMPTY` | error | The affiliate parameter is empty |
| `AFFILIATE_TAG_PLACEHOLDER` | error | Placeholder or template value (`YOUR_TAG`, `{{TAG}}`…) |
| `AFFILIATE_TAG_MISMATCH` | error | Value differs from the one given with `--expected-tag` |
| `CROSS_SITE_LINK` | info | Link between two audited sites |
| `SISTER_SITE_MISSING` | warning | A site does not link to a sister site on any audited page |
| `SISTER_PLACEHOLDER` | warning | "Próximamente" / "Coming soon" instead of a link to a sister site |
| `PAGE_ERROR` | error (warning if `robots.txt` blocks the start page) | The start page could not be audited |

## Output format

**CSV** (UTF-8, CRLF line endings, fields quoted when needed), one row per finding, columns:

`site, page, url, text, type, severity, message_es, message_en`

**JSON** (`--json`):

```text
{
  "meta":     { tool, version, generatedAt, copyright, sites: [{name, url}], options },
  "summary":  [ { site, url, pages_crawled, links_checked, errors, warnings, info, score, counts } ],
  "findings": [ { site, page, url, text, type, severity, message_es, message_en } ],
  "matrix":   { sites: [names], counts: { from: { to: n } } }
}
```

A site's score is `max(0, 100 − 10·errors − 3·warnings)`.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | OK: no findings at the `--fail-on` threshold (also `--help`, `--version`, `--dry-run`) |
| `1` | Findings reach the `--fail-on` threshold |
| `2` | Usage or configuration error (unknown option, unreadable file, CSV/JSON could not be written) |

## Auditing the 11 sites

The bundled `sites.json` lists the 11 sites (Fe Viva Store, Rosario y Gracia, Mística Arcana, Libros Cumbre, Relicario Coleccionables, Gentleman Gold, Tech Diario, Byte Central, Móvil Zona, Vital Mente and Casa Éxito, all under `*.polsia.io`). If a domain differs, edit `sites.json` (format `{"Name": "https://domain"}`) or pass your own file with `--sites`.

```bash
node bin/affiliate-link-auditor.js                         # 25 pages per site
node bin/affiliate-link-auditor.js --max-pages 3 --csv report.csv
```

The matrix and cross-site findings use the names from `sites.json`; links among the 11 sites are detected automatically.

## Limitations

- **JavaScript is not executed**: only the HTML the server returns is analysed; links built in the browser are not seen.
- **Amazon (and other stores) may block automated checks**; those show up as `UNVERIFIED_LINK` (warning). Short links (`amzn.to`, `a.co`) carry the tag server-side and cannot be inspected.
- Only same-origin HTML pages are crawled, up to `--max-pages`, reading at most 2 MiB per page.
- **Read-only**: it submits no forms, logs in nowhere and changes nothing on the audited sites.
- It respects `robots.txt` unless you pass `--ignore-robots` (only for sites you own).
- It does not verify that an affiliate tag is valid or active in the program; it only checks that it is present, non-empty, not a placeholder and — if requested — equal to the expected one.

## License

Source-available under a proprietary license; **not open source**. Summary (non-binding; the full terms in [LICENSE](LICENSE) control): you may run and read the software for free for personal non-commercial use and to audit your own sites, and modify it privately. Without a written license you may not redistribute it, sell it, offer it as a service, include it in a commercial product or remove its notices. For other uses see [LICENSING.md](LICENSING.md). See also [NOTICE](NOTICE), [TRADEMARKS.md](TRADEMARKS.md), [USAGE_POLICY.md](USAGE_POLICY.md), [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

**Legal:** [TERMS.md](TERMS.md) (terms of use) · [PRIVACY.md](PRIVACY.md) (privacy) · [DMCA.md](DMCA.md) (copyright notices) · [AUTHORSHIP.md](AUTHORSHIP.md) (authorship record) · [COPYRIGHT_HEADERS.md](COPYRIGHT_HEADERS.md) (headers guide).

"ElementX™" and "ElementX Corporation™" are used as unregistered trademarks (™ only); no trademark registration is claimed.

### Minification and obfuscation

The build distributed in `dist/` is minified (one file, shortened identifiers) and lightly obfuscated (string array and identifier renaming; no anti-debugging or self-defending code). This is applied **only** to `dist/`; `src/` stays readable. It makes analysis harder but offers **no absolute protection**, and it should not be treated as a security measure. To rebuild: `npm ci && npm run build` (`npm run build:min` produces the minified-only build).

### Notice

The notices and legal texts in this repository are informational and are **not legal advice**.
