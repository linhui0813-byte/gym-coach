#!/bin/sh
# Two builds of the release variant. Never use a persistent signer or feed.
set -eu
umask 077
cd "$(dirname "$0")/.."
: "${TMPDIR:?}"
keep=
if [ "$#" -ne 0 ]; then
    [ "$#" -eq 1 ] && [ "$1" = --keep-test-apk ] || {
        echo "Usage: sh android/test/pair.sh [--keep-test-apk]" >&2
        exit 1
    }
    keep="${TMPDIR:?}/Gym-Coach-TEST-ONLY-0.0.2.apk"
fi
out=$(mktemp -d "${TMPDIR:?}/pair.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
export TMPDIR="$out"
tools="${ANDROID_HOME:?}/build-tools/35.0.0"
export GC_KEYSTORE="$out/test.p12" GC_STORE_PASS_FILE="$out/password"
export GC_VERSION_CODE=1
node -p "require('node:crypto').randomBytes(24).toString('hex')" > "$GC_STORE_PASS_FILE"
test_key() {
    keytool -genkeypair -keystore "$1" -storetype PKCS12 -storepass:file "$GC_STORE_PASS_FILE" \
        -alias gymcoach -keyalg RSA -keysize 2048 -validity 2 -dname "CN=TEST ONLY" -noprompt
}
reject() {
    if "$@" > "$out/rejected.log" 2>&1; then
        echo "Unexpected success: $1" >&2
        exit 1
    fi
}
test_key "$GC_KEYSTORE"
keytool -exportcert -keystore "$GC_KEYSTORE" -storepass:file "$GC_STORE_PASS_FILE" -alias gymcoach -file "$out/test.der"
GC_SIGNER_SHA256=$(shasum -a 256 "$out/test.der" | cut -d' ' -f1)
export GC_SIGNER_SHA256
reject env GC_STORE_PASS_FILE= sh build.sh --release "$out/invalid.apk"
reject env GC_SIGNER_SHA256=$(printf '%064d' 0) sh build.sh --release "$out/invalid.apk"
grep -Fq 'Wrong signer' "$out/rejected.log"
reject sh build.sh
reject sh build.sh --persistent "$out/invalid.apk"
reject env GC_VERSION_CODE=0 sh build.sh --release "$out/invalid.apk"
test ! -e "$out/invalid.apk"

for code in 1 2; do
    GC_VERSION_CODE=$code
    apk="$out/$code.apk"
    if [ "$code" = 1 ]; then GC_PACKAGING=bridge sh build.sh --release "$apk"
    else sh build.sh --release "$apk"; fi
    printf 'TEST %s: %s bytes\n' "$code" "$(wc -c < "$apk" | tr -d ' ')"
    "$tools/apksigner" verify --print-certs "$apk" > "$out/verified"
    grep -Fxq "Signer #1 certificate SHA-256 digest: $GC_SIGNER_SHA256" "$out/verified"
    printf 'Test build %s\nSecond line 💪' "$code" > "$out/notes"
    sh stage.sh "$apk" "$out/notes" "$out/feed"
    node test/staged.mjs "$out"
    unzip -p "$apk" assets/resources.txt > "$out/signed$code"
    cmp "$out/signed$code" "$out/feed/resources.txt"
done
cmp "$out/signed1" "$out/signed2"
( unset GC_VERSION_CODE ANDROID_HOME
  sh catalog-stage.sh --first "$out/standalone"
  sh catalog-stage.sh "$out/standalone" "$out/rebuilt"
  cmp "$out/signed2" "$out/standalone"
  cmp "$out/rebuilt" "$out/standalone"
  reject sh catalog-stage.sh "$out/notes" "$out/invalid-feed"
  test ! -e "$out/invalid-feed"
  echo "Independent catalog staging and identical regeneration verified without Android SDK or APK version"
)
test "$(wc -c < "$out/2.apk")" -lt 1048576
sh test/migration.sh "$out/1.apk" "$out/2.apk" "$out/test.der" "${LEGACY_APK:-}"
cp "$out/feed/update.txt" "$out/current"
stage() { sh stage.sh "$1" "$out/notes" "$out/feed"; }
reject stage "$out/2.apk"
grep -Fq 'Build must increase' "$out/rejected.log"
GC_VERSION_CODE=1
reject stage "$out/1.apk"
grep -Fq 'Build must increase' "$out/rejected.log"
GC_VERSION_CODE=3
reject stage "$out/2.apk"
cmp "$out/current" "$out/feed/update.txt"

# Use an empty directory so rollback detection cannot mask a signer failure.
test_key "$out/other.p12"
"$tools/apksigner" sign --ks "$out/other.p12" --ks-pass "file:$GC_STORE_PASS_FILE" \
    --v4-signing-enabled false --out "$out/other.apk" "$out/2.apk"
GC_VERSION_CODE=2
reject sh stage.sh "$out/other.apk" "$out/notes" "$out/new"
grep -Fxq 'APK signer mismatch' "$out/rejected.log"
printf 'corrupt' >> "$out/2.apk"
reject sh stage.sh "$out/2.apk" "$out/notes" "$out/new"
test ! -e "$out/new/update.txt"
echo "Verified two TEST builds, signer continuity, staging, rollback and failure cases"
if [ -n "$keep" ]; then
    # staged.mjs checked these bytes before the corruption test. Never replace an existing file.
    node -e 'require("node:fs").linkSync(process.argv[1], process.argv[2])' \
        "$out/feed/Gym-Coach-0.0.2.apk" "$keep"
fi
