#!/usr/bin/env bash
# 构建 APK：同步网页资源 → Gradle 构建 → 输出到 dist/
#
#   ./scripts/build-apk.sh            # debug 包（可直接安装调试）
#   ./scripts/build-apk.sh release    # release 包（自动签名）
#
# 首次构建 release 会自动生成本机签名密钥（~/.android/english-hero-release.keystore）
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
VARIANT=${1:-debug}

# JDK：优先 JAVA_HOME，否则用 Gradle 缓存里的 Temurin 17
JDK=${JAVA_HOME:-}
if [ -z "$JDK" ]; then
  JDK=$(ls -d "$HOME"/.gradle/jdks/*/*/Contents/Home 2>/dev/null | head -1 || true)
fi
if [ -z "$JDK" ] || [ ! -x "$JDK/bin/java" ]; then
  echo "找不到 JDK 17，请设置 JAVA_HOME" >&2
  exit 1
fi
export JAVA_HOME="$JDK"

# Gradle：用本机缓存的分发包，避免额外下载
GRADLE=$(find "$HOME/.gradle/wrapper/dists" -maxdepth 5 -type f -path '*/bin/gradle' 2>/dev/null | sort | tail -1 || true)
if [ -z "$GRADLE" ]; then
  GRADLE=$(command -v gradle || true)
fi
if [ -z "$GRADLE" ]; then
  echo "找不到 Gradle 分发包，请先安装 Gradle" >&2
  exit 1
fi

if [ "$VARIANT" = "release" ]; then
  KS="$HOME/.android/english-hero-release.keystore"
  PROPS="$ROOT/android/keystore.properties"
  if [ ! -f "$KS" ]; then
    echo "==> 生成本机 release 签名密钥"
    PASS=$(openssl rand -hex 16)
    "$JAVA_HOME/bin/keytool" -genkeypair -v \
      -keystore "$KS" -storetype PKCS12 -alias english-hero \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "$PASS" -keypass "$PASS" \
      -dname "CN=English Hero, O=English Hero, C=CN" >/dev/null
    cat > "$PROPS" <<EOF
storeFile=$KS
storePassword=$PASS
keyAlias=english-hero
keyPassword=$PASS
EOF
    chmod 600 "$PROPS"
    echo "    密钥: $KS"
    echo "    口令: $PROPS （别提交到 git；丢了就无法覆盖升级）"
    echo "    口令内容: $PASS"
  fi
  TASK=assembleRelease
  OUT="$ROOT/android/app/build/outputs/apk/release"
else
  TASK=assembleDebug
  OUT="$ROOT/android/app/build/outputs/apk/debug"
fi

"$ROOT/scripts/sync-web.sh"

echo "==> gradle $TASK"
"$GRADLE" -p "$ROOT/android" "$TASK" --console=plain -q

APK=$(ls -t "$OUT"/*.apk | head -1)
mkdir -p "$ROOT/dist"
cp "$APK" "$ROOT/dist/english-hero-$VARIANT.apk"
echo "==> done: dist/english-hero-$VARIANT.apk ($(du -h "$ROOT/dist/english-hero-$VARIANT.apk" | cut -f1))"
