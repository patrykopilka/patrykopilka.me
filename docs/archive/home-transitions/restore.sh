#!/usr/bin/env bash
# The comparison tool uses the homepage from before Starfall was integrated.
set -euo pipefail
cd "$(dirname "$0")/../../.."
base=766c2033fcf89609b28bc367d9e0c34c136fb78b
archive=docs/archive/home-transitions
git cat-file -e "$base^{commit}"
mkdir -p review
dir=$(mktemp -d review/home-transitions.XXXXXX)
git archive "$base" apps packages scripts package.json package-lock.json | tar -xf - -C "$dir"
mkdir -p "$dir/review"
cp -R "$archive/transitions" "$dir/review/"
cd "$dir"
npm ci --no-audit --no-fund
cd review/transitions
node build.mjs
test -s Passages.html
printf 'Open %s/Passages.html\n' "$PWD"
