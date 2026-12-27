# affiliate-link-auditor

Free read-only CLI to audit affiliate websites in batch: broken links, empty affiliate tags, cross-site links. CSV/JSON export. © 2026 Anthony Atencio / ElementX Corporation.

CLI gratuita de solo lectura para auditar sitios de afiliados en lote: enlaces rotos, etiquetas de afiliado vacías, enlaces entre sitios. Exporta CSV/JSON.

```
node bin/affiliate-link-auditor.js --help
node bin/affiliate-link-auditor.js --dry-run          # plan only, zero network requests
node bin/affiliate-link-auditor.js --url https://example.com --lang en --json report.json
npm test
```

Node >= 18, zero runtime dependencies. Only GET/HEAD requests, no telemetry. Audit only sites you own or have permission to audit ([USAGE_POLICY.md](USAGE_POLICY.md)).

**License:** source-available, *not* open source — free for personal non-commercial use. See [LICENSE](LICENSE), [NOTICE](NOTICE), [TRADEMARKS.md](TRADEMARKS.md), [LICENSING.md](LICENSING.md).

Full documentation is planned for phase 2.
