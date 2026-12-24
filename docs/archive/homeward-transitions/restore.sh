#!/usr/bin/env bash
# Rebuild the gallery against the original Signature site, before Reprise.
set -euo pipefail
cd "$(dirname "$0")/../../.."
base=3b5996c1b35d3598c724ffc193f0ad7eebe83640
archive=docs/archive/homeward-transitions
git cat-file -e "$base^{commit}"
mkdir -p review
dir=$(mktemp -d review/homeward-transitions.XXXXXX)
git archive "$base" apps packages scripts package.json package-lock.json | tar -xf - -C "$dir"
mkdir -p "$dir/review"
cp -R "$archive/returns" "$dir/review/"
cd "$dir"
npm ci --no-audit --no-fund
cd review/returns
node build.mjs
test -s Homeward.html
test -s dist/index.html
printf 'Open %s/Homeward.html\n' "$PWD"
