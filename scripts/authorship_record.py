#!/usr/bin/env python3
# © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.
"""Create or verify an authorship manifest (SHA-256 of every file + root hash).

Usage:
    python3 scripts/authorship_record.py            # generate
    python3 scripts/authorship_record.py --verify   # verify

Evidence of creation date/content only; not a copyright registration.
Not legal advice.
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
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT_HASH_METHOD = "sha256 of lines '<sha256>  <path>\\n' sorted by path"
NOTE = "Evidence of creation date/content only; not a copyright registration."


def list_files():
    """Files tracked by git plus new non-ignored files; fallback: walk the tree."""
    paths = None
    try:
        out = subprocess.run(
            ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            cwd=ROOT,
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        ).stdout
        paths = [p.decode("utf-8") for p in out.split(b"\0") if p]
    except (OSError, subprocess.CalledProcessError):
        paths = None
    if paths is None:
        paths = []
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dirnames[:] = [d for d in dirnames if d != ".git"]
            for name in filenames:
                rel = os.path.relpath(os.path.join(dirpath, name), ROOT)
                paths.append(rel.replace(os.sep, "/"))
    result = set()
    for p in paths:
        p = p.replace(os.sep, "/")
        if p in EXCLUDED:
            continue
        if os.path.isfile(os.path.join(ROOT, p)):
            result.add(p)
    return sorted(result)


def sha256_file(path):
    h = hashlib.sha256()
    with open(os.path.join(ROOT, path), "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def root_hash(files):
    """files: {path: sha256}. Hash of '<sha256>  <path>\\n' lines sorted by path."""
    h = hashlib.sha256()
    for path in sorted(files):
        h.update(("%s  %s\n" % (files[path], path)).encode("utf-8"))
    return h.hexdigest()


def generate():
    files = {p: sha256_file(p) for p in list_files()}
    rh = root_hash(files)
    manifest = {
        "author": AUTHOR,
        "generated_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "hash_algorithm": "SHA-256",
        "root_hash_method": ROOT_HASH_METHOD,
        "file_count": len(files),
        "root_hash": rh,
        "files": files,
        "note": NOTE,
    }
    with open(os.path.join(ROOT, MANIFEST), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2, sort_keys=True)
        f.write("\n")
    with open(os.path.join(ROOT, MANIFEST_SHA), "w", encoding="utf-8", newline="\n") as f:
        f.write("%s  root_hash\n" % rh)
    print("Wrote %s and %s" % (MANIFEST, MANIFEST_SHA))
    print("Files: %d" % len(files))
    print("Root hash: %s" % rh)
    return 0


def verify():
    try:
        with open(os.path.join(ROOT, MANIFEST), "r", encoding="utf-8") as f:
            manifest = json.load(f)
        recorded = manifest["files"]
        recorded_root = manifest["root_hash"]
    except (OSError, ValueError, KeyError) as exc:
        print("FAILED: cannot read %s (%s)" % (MANIFEST, exc))
        return 1
    ok = True
    current = set(list_files())
    for path in sorted(recorded):
        if path not in current:
            print("MISSING: %s" % path)
            ok = False
        elif sha256_file(path) != recorded[path]:
            print("CHANGED: %s" % path)
            ok = False
    for path in sorted(current - set(recorded)):
        print("NEW: %s" % path)
        ok = False
    if root_hash(recorded) != recorded_root:
        print("CHANGED: root hash does not match the recorded file list")
        ok = False
    if ok:
        print("OK: files match the manifest")
        return 0
    print("FAILED")
    return 1


def main(argv):
    if "--verify" in argv[1:]:
        return verify()
    return generate()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
