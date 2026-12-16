#!/bin/sh
# Native debug build using only the installed SDK, JDK and repository dependencies.
set -eu
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to an Android SDK with platform 35 and build-tools 35.0.0}"
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir "$out/classes" "$out/dex"
node catalog.mjs "$out/assets"
"$tools/aapt2" compile --dir res -o "$out/res.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml --java "$out/gen" \
    -A "$out/assets" -0 png -o "$out/base.apk" "$out/res.zip"
javac -encoding UTF-8 -Xlint:-options -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" \
    -d "$out/classes" src/*.java "$out/gen/coach/spike/debug/R.java"
jar cf "$out/app.jar" -C "$out/classes" .
"$tools/d8" --debug --min-api 26 --lib "$platform" --output "$out/dex" "$out/app.jar"
zip -q -j "$out/base.apk" "$out/dex/classes.dex"
"$tools/zipalign" 4 "$out/base.apk" "$out/aligned.apk"

# Disposable signing material never enters the source tree or the developer's keychain.
export DEBUG_PASSWORD="$(node -p "require('node:crypto').randomBytes(24).toString('hex')")"
keytool -genkeypair -keystore "$out/debug.p12" -storetype PKCS12 -storepass:env DEBUG_PASSWORD \
    -alias debug -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Android Debug" -noprompt
"$tools/apksigner" sign --ks "$out/debug.p12" --ks-pass env:DEBUG_PASSWORD \
    --v4-signing-enabled false --out "$out/coach.apk" "$out/aligned.apk"
unset DEBUG_PASSWORD
"$tools/apksigner" verify --verbose "$out/coach.apk"
"$tools/zipalign" -c 4 "$out/coach.apk"
node test/apk.mjs "$out/coach.apk" "$tools"
mkdir -p build
mv "$out/coach.apk" build/gym-coach-debug.apk
echo "Built android/build/gym-coach-debug.apk"
