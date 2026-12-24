#!/usr/bin/env bash
# Rebuild the ten studies in a fresh, ignored folder, using their original homepage.
set -euo pipefail
cd "$(dirname "$0")/../../.."
base=16e98e9109b06bffb97bf47366a1f4e0c1a0d1b5
archive=docs/archive/orbital-designs
git cat-file -e "$base^{commit}"
mkdir -p review
dir=$(mktemp -d review/orbital-archive.XXXXXX)
git archive "$base" | tar -xf - -C "$dir"
git apply --unidiff-zero --directory="$dir" "$archive/preview.patch"
mkdir -p "$dir/review"
cp -R "$archive/orbital" "$dir/review/"
cd "$dir"
npm ci --no-audit --no-fund
node review/orbital/build.mjs
node review/orbital/standalone.mjs
printf 'Open %s/review/orbital/Orbital.html\n' "$PWD"
