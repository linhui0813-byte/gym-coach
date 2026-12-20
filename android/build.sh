#!/bin/sh
# Native release build using only the installed SDK, JDK and repository dependencies.
set -eu
umask 077
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
tools="${ANDROID_HOME:?}/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
out=$(mktemp -d "${TMPDIR:?}/build.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
. "$android/tools/signing.sh"
[ "$#" -eq 4 ] && [ "$1" = --release ] && [ -n "$2" ] || {
    echo "Internal APK builder. Use sh android/stage.sh to prepare a release." >&2
    exit 1
}
dest=$2
[ ! -e "$dest" ] && [ ! -L "$dest" ] || { echo "APK destination exists" >&2; exit 1; }
prepare_signer
code=$GC_VERSION_CODE
manifest="$android/AndroidManifest.xml"
mkdir "$out/classes" "$out/dex"
mode=${GC_PACKAGING:-light}
node "$android/catalog.mjs" "$out/assets" "$out/payload" "$mode"
feed_tool --resources "$out/payload" "$out/assets/resources.txt"
"$tools/aapt2" compile --dir "$android/res" -o "$out/res.zip"
cp "$3" "$out/assets/version.txt"
apk_tool link "$3" "$4" "$tools/aapt2" link -I "$platform" --manifest "$manifest" --java "$out/gen" \
    --version-code "$code" \
    -A "$out/assets" -0 png -o "$out/base.apk" "$out/res.zip"
javac -encoding UTF-8 -Xlint:-options -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" \
    -d "$out/classes" "$android"/src/*.java "$out/gen/io/github/linhui0813byte/gymcoach/R.java"
jar cf "$out/app.jar" -C "$out/classes" .
"$tools/d8" --release --min-api 26 --lib "$platform" --output "$out/dex" "$out/app.jar"
zip -q -j "$out/base.apk" "$out/dex/classes.dex"
"$tools/zipalign" 4 "$out/base.apk" "$out/aligned.apk"

"$tools/apksigner" sign --ks "$GC_KEYSTORE" --ks-type PKCS12 --ks-key-alias gymcoach \
        --ks-pass "file:$GC_STORE_PASS_FILE" \
        --v4-signing-enabled false --out "$out/coach.apk" "$out/aligned.apk"
apk_tool verify "$3" "$4" "$out/coach.apk"
"$tools/zipalign" -c 4 "$out/coach.apk"
node "$android/test/apk.mjs" "$out/coach.apk" "$tools" "$code" "$3" "$4" "$mode"
mkdir -p "$(dirname "$dest")"
mv "$out/coach.apk" "$dest"
echo "Built ${dest##*/}"
