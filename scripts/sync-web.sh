#!/usr/bin/env bash
# 把仓库根目录的网页资源同步进 Android assets（网页只保留一份，构建时复制）
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEST="$ROOT/android/app/src/main/assets/www"

rm -rf "$DEST"
mkdir -p "$DEST/js"

cp "$ROOT/index.html" "$DEST/"
cp "$ROOT/style.css" "$DEST/"
cp "$ROOT"/js/*.js "$DEST/js/"

echo "synced web assets -> ${DEST#$ROOT/}"
ls -1 "$DEST" "$DEST/js"
