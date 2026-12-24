#!/usr/bin/env bash
# Use the original Starfall homepage and public destinations from before Signature.
set -euo pipefail
cd "$(dirname "$0")/../../.."
base=5fd40c1c50a7d05cc681762e4a02db5ab0c00bbf
archive=docs/archive/planet-transitions
git cat-file -e "$base^{commit}"
mkdir -p review
dir=$(mktemp -d review/planet-transitions.XXXXXX)
git archive "$base" apps packages scripts package.json package-lock.json | tar -xf - -C "$dir"
mkdir -p "$dir/review"
cp -R "$archive/arrivals" "$dir/review/"
cd "$dir"
npm ci --no-audit --no-fund
cd review/arrivals
node build.mjs
test -s Arrivals.html
test -s dist/index.html
printf 'Open %s/Arrivals.html\n' "$PWD"
