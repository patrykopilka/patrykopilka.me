#!/usr/bin/env bash
# Rebuild the gallery against the original Reprise site, before Wormhole.
set -euo pipefail
cd "$(dirname "$0")/../../.."
base=751077ba7f20b4990dee497035a3291de18d060f
archive=docs/archive/black-hole-transitions
git cat-file -e "$base^{commit}"
mkdir -p review
dir=$(mktemp -d review/black-hole-transitions.XXXXXX)
git archive "$base" apps packages scripts package.json package-lock.json | tar -xf - -C "$dir"
mkdir -p "$dir/review"
cp -R "$archive/singularity" "$dir/review/"
cd "$dir"
npm ci --no-audit --no-fund
cd review/singularity
node build.mjs
test -s Singularity.html
test -s dist/index.html
printf 'Open %s/Singularity.html\n' "$PWD"
