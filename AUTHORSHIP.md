# Authorship record

Author: Anthony Atencio. Owner: Anthony Atencio / ElementX Corporation.

`scripts/authorship_record.py` (Python 3, standard library only) creates:

- `AUTHORSHIP_MANIFEST.json` — SHA-256 of every file, a UTC timestamp, the
  author, and a combined **root hash**.
- `AUTHORSHIP_MANIFEST.sha256` — the root hash, in a one-line text file.

Files covered: files tracked by git (plus new files not ignored by git); if git
is unavailable, all files in the folder. `.git` and the two manifest files are
excluded.

## Usage

    python3 scripts/authorship_record.py            # generate
    python3 scripts/authorship_record.py --verify   # check files against manifest

The root hash is the SHA-256 of the text lines `<sha256>  <path>\n` for each
file, sorted by path (UTF-8, `/` separators).

## Timestamping the root hash for free

1. **Git commit date:** commit the manifest and push it. The commit records a
   date, but it is set by the committer and is weak evidence by itself.
2. **OpenTimestamps:** install the client (`pip install opentimestamps-client`)
   and run `ots stamp AUTHORSHIP_MANIFEST.json`. Keep the `.ots` file; later,
   `ots upgrade` and `ots verify` prove the file existed when it was anchored
   to the Bitcoin blockchain.
3. **Publish the hash:** post the root hash somewhere with a public, dated
   record (a signed git tag, a release note, a social post, an email to
   yourself). Third-party dated records are stronger.

## What this is — and is not

This is **evidence of the creation date and content** of the files. It is
**not a copyright registration** and does not by itself grant any right.
Copyright arises on creation in most countries; registration (where available)
is a separate step. This is not legal advice.
