# Privacy

© 2026 Anthony Atencio / ElementX Corporation.

**Summary:** the Tool does not collect personal data and does not send telemetry, analytics or usage reports to the Owner or anyone else.

## What was verified

This repository contains the Tool's source code (`src/`, `bin/`) and the distributed build (`dist/`). The source was read and searched for network and file access. Findings for the current source:

- The only network call is `fetch()` in `src/crawler.js`. No other network modules (such as `http`, `https`, `net` or `dns`) are used.
- Requests use only the `GET` and `HEAD` methods, with `credentials: 'omit'`. The code sets no cookies and no authorization headers. Only `user-agent` and `accept` headers are sent. The User-Agent identifies the Tool; it does not carry personal data.
- Only `http:` and `https:` URLs are requested. URLs with embedded credentials are refused.
- Requests go to the URLs the user supplies (or the bundled `sites.json` if none is given), to `/robots.txt` of the audited origins (unless `--ignore-robots` is used), and to the links found on the crawled pages that are checked. Redirects are followed manually, up to a fixed limit.
- No telemetry, analytics, crash reporting or update check exists in the source, and no server operated by the Owner is contacted. The User-Agent string contains the project's public repository URL as an identifier; that URL is sent to audited sites as part of the header text and is never requested by the Tool.
- Files are written only by the `--csv` and `--json` options, to the path the user gives (`src/cli.js`).
- The distributed build in `dist/` is bundled from `src/`. Its only Node built-in imports are `node:fs` and `node:path`, and it contains a single `fetch(` call.
- The test suite checks that only GET and HEAD are sent, without cookies or authorization.

This was checked by reading and searching the code at the time of writing. It is not an independent audit and applies only to the code in this repository.

## Network behaviour

By its purpose (checking links) the Tool makes network requests. It is intended to request only the URLs the user supplies and the links found on those pages that it checks. It does not contact any server operated by the Owner.

## Local data

Any CSV/JSON export is written locally, where the user chooses. The Owner has no access to it.

## Third parties

Audited websites see your requests (for example your IP address) in their logs. This is outside the Owner's control.

## Questions

selementx12@gmail.com

Not legal advice.
