#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
APP_MAIN="$ANDROID_DIR/app/src/main"
BUILD_DIR="$ANDROID_DIR/build"
DIST_DIR="$ROOT_DIR/dist"
KEYSTORE_DIR="$ANDROID_DIR/keystore"
KEYSTORE_FILE="$KEYSTORE_DIR/gym-tracker.jks"
KEY_ALIAS="gymtracker"
KEY_PASS="${GYM_KEYSTORE_PASS:-gymtracker123}"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
BUILD_TOOLS="${ANDROID_BUILD_TOOLS:-$ANDROID_SDK/build-tools/35.0.0}"
PLATFORM_JAR="${ANDROID_PLATFORM_JAR:-$ANDROID_SDK/platforms/android-35/android.jar}"

AAPT2="$BUILD_TOOLS/aapt2"
D8="$BUILD_TOOLS/d8"
ZIPALIGN="$BUILD_TOOLS/zipalign"
APKSIGNER="$BUILD_TOOLS/apksigner"

for tool in "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER"; do
  if [[ ! -x "$tool" ]]; then
    echo "Błąd: nie znaleziono narzędzia Android SDK: $tool" >&2
    exit 1
  fi
done

if [[ ! -f "$PLATFORM_JAR" ]]; then
  echo "Błąd: nie znaleziono android.jar: $PLATFORM_JAR" >&2
  exit 1
fi

echo "==> Czyszczenie katalogu roboczego..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/assets/www" "$DIST_DIR" "$KEYSTORE_DIR"

echo "==> Kopiowanie zasobów interfejsu (public/ -> assets/www/)..."
cp -R "$ROOT_DIR/public/." "$BUILD_DIR/assets/www/"

echo "==> Kompilacja zasobów Androida (aapt2 compile)..."
"$AAPT2" compile --dir "$APP_MAIN/res" -o "$BUILD_DIR/compiled_res.zip"

echo "==> Linkowanie APK i generowanie R.java (aapt2 link)..."
"$AAPT2" link \
  -I "$PLATFORM_JAR" \
  --manifest "$APP_MAIN/AndroidManifest.xml" \
  -A "$BUILD_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 35 \
  --auto-add-overlay \
  -o "$BUILD_DIR/unsigned-unaligned.apk" \
  "$BUILD_DIR/compiled_res.zip"

echo "==> Kompilacja kodu Java (javac)..."
mapfile -t JAVA_FILES < <(find "$APP_MAIN/java" "$BUILD_DIR/gen" -name "*.java" | sort)
javac \
  -encoding UTF-8 \
  -source 11 \
  -target 11 \
  -Xlint:-options \
  -cp "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "${JAVA_FILES[@]}"

echo "==> Kompilacja bytecode do DEX (d8)..."
mapfile -t CLASS_FILES < <(find "$BUILD_DIR/classes" -name "*.class" | sort)
"$D8" \
  --release \
  --min-api 26 \
  --lib "$PLATFORM_JAR" \
  --output "$BUILD_DIR/dex" \
  "${CLASS_FILES[@]}"

echo "==> Pakowanie classes.dex do APK..."
python3 - "$BUILD_DIR/unsigned-unaligned.apk" "$BUILD_DIR/dex" <<'PY'
import glob
import os
import sys
import zipfile

apk_path, dex_dir = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk_path, "a", compression=zipfile.ZIP_DEFLATED) as zf:
    for dex_file in sorted(glob.glob(os.path.join(dex_dir, "classes*.dex"))):
        zf.write(dex_file, os.path.basename(dex_file))
PY

echo "==> Wyrównywanie APK (zipalign)..."
"$ZIPALIGN" -f -p 4 "$BUILD_DIR/unsigned-unaligned.apk" "$BUILD_DIR/unsigned-aligned.apk"

if [[ ! -f "$KEYSTORE_FILE" ]]; then
  echo "==> Generowanie lokalnego klucza podpisywania ($KEYSTORE_FILE)..."
  keytool -genkeypair \
    -v \
    -keystore "$KEYSTORE_FILE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Gym Tracker, OU=Personal, O=michiw22, L=PL, C=PL" >/dev/null 2>&1
fi

OUTPUT_APK="$DIST_DIR/gym-tracker.apk"
echo "==> Podpisywanie APK (apksigner)..."
"$APKSIGNER" sign \
  --ks "$KEYSTORE_FILE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUTPUT_APK" \
  "$BUILD_DIR/unsigned-aligned.apk"

echo "==> Weryfikacja podpisu APK..."
"$APKSIGNER" verify --verbose "$OUTPUT_APK"

APK_SIZE="$(du -h "$OUTPUT_APK" | cut -f1)"
echo ""
echo "Sukces! Zbudowano podpisany plik APK:"
echo "  $OUTPUT_APK ($APK_SIZE)"
