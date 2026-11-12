#!/usr/bin/env bash
# Builds the host code package for deploy/update.sh (B12): pnpm pack:host [ref] [out-dir]
# Default ref origin/main, default out-dir the current folder. The package holds only committed files
# (git archive), so deploy/.env and other local files can never be inside it.
set -euo pipefail
ref="${1:-origin/main}"; out="${2:-.}"
sha=$(git rev-parse --short "$ref^{commit}")
git cat-file -e "$ref:deploy/update.sh" 2>/dev/null || { echo "deploy/update.sh is not in $ref" >&2; exit 1; }
file="$out/pa-$(git show -s --format=%cd --date=format:%Y%m%d-%H%M "$ref")-$sha.tar.gz"
git archive --format=tar.gz -o "$file" "$ref"
echo "$file ($(du -h "$file" | cut -f1)), version: $(tar xzf "$file" -O deploy/VERSION)"
