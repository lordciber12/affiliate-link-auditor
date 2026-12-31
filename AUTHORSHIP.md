# Authorship record

Author: Anthony Atencio. Owner: Anthony Atencio / ElementX Corporation.

## What the script does

`scripts/authorship_record.py` (Python 3, standard library only) creates:

- `AUTHORSHIP_MANIFEST.json`: the SHA-256 of every file, a UTC timestamp, the author and a combined root hash.
- `AUTHORSHIP_MANIFEST.sha256`: the root hash, on one line.

Files covered: files tracked by git (plus new files that are not ignored). If git is unavailable, all files are covered. `.git` and the two manifest files are excluded.

## Usage

```
python3 scripts/authorship_record.py            # generate
python3 scripts/authorship_record.py --verify   # verify
```

Root hash = SHA-256 of the text lines `<sha256>  <path>\n`, one per file, sorted by path (UTF-8, `/` as separator).

## Free timestamping

1. Git commit date (weak by itself).
2. OpenTimestamps: `pip install opentimestamps-client`, then `ots stamp AUTHORSHIP_MANIFEST.json`. Keep the `.ots` file and later run `ots upgrade` / `ots verify`.
3. Publish the root hash somewhere with a public, dated record (signed tag, release note, post, email to yourself).

## What this is and is not

This is evidence of creation date and content. It is **not** a copyright registration. Copyright arises on creation in most countries; registration is a separate step.

Not legal advice.
