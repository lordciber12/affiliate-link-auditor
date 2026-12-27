#!/usr/bin/env python3
# © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.
"""Generate (or verify) AUTHORSHIP_MANIFEST.json / .sha256 for this repository.

Standard library only. Usage:
    python3 scripts/authorship_record.py [--verify]
"""
import datetime
import hashlib
import json
import os
import subprocess
import sys

AUTHOR = "Anthony Atencio / ElementX Corporation"
MANIFEST = "AUTHORSHIP_MANIFEST.json"
MANIFEST_SHA = "AUTHORSHIP_MANIFEST.sha256"
EXCLUDED = {MANIFEST, MANIFEST_SHA}


def repo_root():
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def list_files(root):
    """Tracked files (+ untracked, non-ignored); fall back to a directory walk."""
    paths = None
    try:
        out = subprocess.run(
            ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            cwd=root, check=True, capture_output=True,
        ).stdout.decode("utf-8")
        paths = [p for p in out.split("\0") if p]
    except (OSError, subprocess.CalledProcessError):
        paths = []
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x != ".git"]
            for f in files:
                paths.append(os.path.relpath(os.path.join(d, f), root))
    result = set()
    for p in paths:
        p = p.replace(os.sep, "/")
        if p in EXCLUDED or p == ".git" or p.startswith(".git/"):
            continue
        if os.path.isfile(os.path.join(root, p)):
            result.add(p)
    return sorted(result)


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def root_hash(files):
    h = hashlib.sha256()
    for path in sorted(files):
        h.update(("%s  %s\n" % (files[path], path)).encode("utf-8"))
    return h.hexdigest()


def generate(root):
    files = {p: sha256_file(os.path.join(root, p)) for p in list_files(root)}
    manifest = {
        "author": AUTHOR,
        "generated_utc": datetime.datetime.now(datetime.timezone.utc)
        .replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "hash_algorithm": "SHA-256",
        "root_hash_method": "sha256 of lines '<sha256>  <path>\\n' sorted by path",
        "file_count": len(files),
        "root_hash": root_hash(files),
        "files": files,
        "note": "Evidence of creation date/content only; not a copyright registration.",
    }
    with open(os.path.join(root, MANIFEST), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(manifest, fh, indent=2, sort_keys=True)
        fh.write("\n")
    with open(os.path.join(root, MANIFEST_SHA), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("%s  root_hash\n" % manifest["root_hash"])
    print("Wrote %s and %s" % (MANIFEST, MANIFEST_SHA))
    print("Files: %d" % len(files))
    print("Root hash: %s" % manifest["root_hash"])
    return 0


def verify(root):
    with open(os.path.join(root, MANIFEST), encoding="utf-8") as fh:
        manifest = json.load(fh)
    recorded = manifest["files"]
    current = {p: sha256_file(os.path.join(root, p)) for p in list_files(root)}
    bad = False
    for p in sorted(set(recorded) | set(current)):
        if p not in current:
            print("MISSING  %s" % p); bad = True
        elif p not in recorded:
            print("NEW      %s" % p); bad = True
        elif recorded[p] != current[p]:
            print("CHANGED  %s" % p); bad = True
    if root_hash(recorded) != manifest["root_hash"]:
        print("Manifest root hash does not match its file list"); bad = True
    print("FAILED" if bad else "OK: files match the manifest")
    return 1 if bad else 0


def main(argv):
    root = repo_root()
    if "--verify" in argv:
        return verify(root)
    return generate(root)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
