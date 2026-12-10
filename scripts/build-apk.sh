#!/usr/bin/env bash
# 构建 APK：同步网页资源 → Gradle 构建 → 输出到 dist/
#
#   ./scripts/build-apk.sh            # debug 包（可直接安装调试）
#   ./scripts/build-apk.sh release    # release 包（自动签名）
#
# 首次构建 release 会自动生成本机签名密钥（~/.android/english-hero-release.keystore）
# 口令存在 macOS 钥匙串（service=english-hero-keystore），可用 EH_KS_PASS 覆盖；
# 构建期间临时写 android/keystore.properties，构建结束立即删除。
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
  KC_SERVICE="english-hero-keystore"
  PASS_FILE="$HOME/.android/english-hero-keystore.pass"

  # 口令来源：环境变量 EH_KS_PASS > macOS 钥匙串 > 家目录口令文件（非 macOS）
  read_pass() {
    if [ -n "${EH_KS_PASS:-}" ]; then printf '%s' "$EH_KS_PASS"; return; fi
    if command -v security >/dev/null 2>&1; then
      security find-generic-password -a english-hero -s "$KC_SERVICE" -w 2>/dev/null || true
    else
      cat "$PASS_FILE" 2>/dev/null || true
    fi
  }
  save_pass() {
    if command -v security >/dev/null 2>&1; then
      security add-generic-password -a english-hero -s "$KC_SERVICE" -w "$1" -U
      echo "    口令已存入 macOS 钥匙串（service=$KC_SERVICE, account=english-hero）"
      echo "    查看口令: security find-generic-password -a english-hero -s $KC_SERVICE -w"
    else
      printf '%s' "$1" > "$PASS_FILE"
      chmod 600 "$PASS_FILE"
      echo "    口令已存入: $PASS_FILE （权限 600，不在仓库目录）"
    fi
  }

  if [ ! -f "$KS" ]; then
    echo "==> 生成本机 release 签名密钥（只需一次，之后务必备份）"
    PASS=$(openssl rand -hex 16)
    "$JAVA_HOME/bin/keytool" -genkeypair -v \
      -keystore "$KS" -storetype PKCS12 -alias english-hero \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "$PASS" -keypass "$PASS" \
      -dname "CN=English Hero, O=English Hero, C=CN" >/dev/null
    save_pass "$PASS"
    echo "    密钥: $KS"
    echo "    ⚠️  把密钥文件和口令一起备份（加密保存）；丢了就再也无法覆盖升级"
  fi

  PASS=$(read_pass)
  if [ -z "$PASS" ]; then
    cat >&2 <<'EOF'
找不到 release 签名口令。任选一种方式提供：
  1) macOS 钥匙串: security add-generic-password -a english-hero -s english-hero-keystore -w '<口令>' -U
  2) 环境变量:     EH_KS_PASS='<口令>' ./scripts/build-apk.sh release
EOF
    exit 1
  fi

  # 临时签名配置：只活到构建结束（umask 077 + EXIT trap 删除），口令不留在仓库里
  umask 077
  cat > "$PROPS" <<EOF
storeFile=$KS
storePassword=$PASS
keyAlias=english-hero
keyPassword=$PASS
EOF
  trap 'rm -f "$PROPS"' EXIT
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
