#!/bin/sh
# Direct and skipped upgrades from build 5. Never use a persistent signer or feed.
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
export GC_VERSION_CODE=999 # Staging must ignore manually supplied codes.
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
cp="$out/classes:$tools/lib/apksigner.jar"
pkg=io.github.linhui0813byte.gymcoach
javac -encoding UTF-8 -cp "$cp" -d "$out/classes" src/Update.java tools/ApkTool.java test/ReleaseTest.java
java -cp "$cp" "$pkg.ReleaseTest" "$out"
history="$out/history"
printf '%s' '@string/hi $() / "two" \n ? 💪 健身  ' > "$out/name"
printf 'First line\nSecond line 💪' > "$out/notes"
stage() { sh stage.sh "$out/name" "$out/notes" "$history" "$@"; }
init() { stage --init-from "$out/seed7"; }
reject env GC_STORE_PASS_FILE= sh stage.sh "$out/name" "$out/notes" "$history" --init-from "$out/seed7"
reject env GC_SIGNER_SHA256=$(printf '%064d' 0) sh stage.sh "$out/name" "$out/notes" "$history" --init-from "$out/seed7"
grep -Fq 'Wrong signer' "$out/rejected.log"
reject sh build.sh
reject sh build.sh --persistent "$out/invalid.apk"
reject env GC_VERSION_CODE=0 sh build.sh --release "$out/invalid.apk" "$out/name" normal
reject env GC_VERSION_CODE=5 sh build.sh --release "$out/invalid.apk" "$out/name" normal
test ! -e "$out/invalid.apk"
reject stage
reject stage --init-from "$out/seed4"
reject stage --init-from "$out/seed6"
cp "$out/seed7" "$out/bad"
printf 'corrupt' >> "$out/bad"
reject stage --init-from "$out/bad"
test ! -e "$history"
check_release() {
    node test/staged.mjs "$out" "$1"
    java -cp "$cp" "$pkg.ReleaseTest" "$out" "$1"
}
(export GC_PACKAGING=bridge; init)
check_release 8
cmp "$out/seed7" "$history/seed.txt"
reject sh stage.sh "$out/name" "$out/notes" "$out/stale" --init-from "$out/seed5"
test ! -e "$out/stale"
cp "$history/head.txt" "$out/current"
reject init
mkdir "$history/.staging"
reject stage
rmdir "$history/.staging"
mv "$history/8" "$out/saved"
reject stage
mv "$out/saved" "$history/8"
for file in seed.txt head.txt 8/update.txt 8/update-v2.txt 8/resources.txt 8/Gym-Coach-8.apk 8/Gym-Coach-0.0.8.apk; do
    mv "$history/$file" "$out/saved"
    reject stage
    printf 'damaged' > "$history/$file"
    reject stage
    mv "$out/saved" "$history/$file"
done
printf '　 \n' > "$out/blank"
reject sh stage.sh "$out/blank" "$out/notes" "$history"
reject sh stage.sh "$out/name" "$out/blank" "$history"
# Fail after signing and before commit. The next attempt must still be 9.
node -e "process.stdout.write('x'.repeat(16384))" > "$out/large"
reject sh stage.sh "$out/name" "$out/large" "$history"
grep -q 'File too large' "$out/rejected.log"
test ! -e "$history/9"
test ! -e "$history/.staging"
cmp "$out/current" "$history/head.txt"
stage
check_release 9
printf '%s' '0.0.1' > "$out/name"
stage
check_release 10
cmp "$out/seed7" "$history/seed.txt"
cmp "$out/current" "$history/8/update.txt"
cp "$history/head.txt" "$out/head10"
cp "$out/seed10" "$history/head.txt"
reject stage # Valid signature and code, different release.
cp "$out/current" "$history/head.txt"
reject stage
mv "$out/head10" "$history/head.txt"
mv "$history/9" "$out/gap"
reject stage
mkdir "$history/11"
reject stage # Correct number of entries, wrong range.
rmdir "$history/11"
mv "$out/gap" "$history/9"
mkdir "$history/7"
reject stage
rmdir "$history/7"

# A later v1 seed needs no earlier directories. Retry after a failed first build.
( history="$out/later"
  reject stage --init-from "$out/history/10/update-v2.txt"
  test ! -e "$history"
  (export GC_PACKAGING=invalid; reject stage --init-from "$out/history/10/update.txt")
  grep -q 'Unknown packaging mode' "$out/rejected.log"
  cmp "$out/history/10/update.txt" "$history/seed.txt"
  cmp "$history/seed.txt" "$history/head.txt"
  cp "$out/seed10" "$history/head.txt"
  reject stage # The initial head must exactly match the retained seed.
  cp "$out/seed7" "$history/head.txt"
  reject stage
  cp "$out/seed6" "$history/seed.txt"
  cp "$out/seed6" "$history/head.txt"
  reject stage
  cp "$out/history/10/update.txt" "$history/seed.txt"
  cp "$history/seed.txt" "$history/head.txt"
  stage
  cmp "$history/head.txt" "$history/11/update.txt"
  cmp "$history/seed.txt" "$out/history/10/update.txt"
)

cmp "$history/8/resources.txt" "$history/9/resources.txt"
cmp "$history/9/resources.txt" "$history/10/resources.txt"
( unset GC_VERSION_CODE ANDROID_HOME
  sh catalog-stage.sh --first "$out/standalone"
  sh catalog-stage.sh "$out/standalone" "$out/rebuilt"
  cmp "$history/9/resources.txt" "$out/standalone"
  cmp "$out/rebuilt" "$out/standalone"
  reject sh catalog-stage.sh "$out/notes" "$out/invalid-feed"
  test ! -e "$out/invalid-feed"
  echo "Independent catalog staging and identical regeneration verified without Android SDK or APK version"
)
test "$(wc -c < "$history/9/Gym-Coach-9.apk")" -lt 1048576
sh test/migration.sh "$history/8/Gym-Coach-8.apk" "$history/9/Gym-Coach-9.apk" "$out/test.der" "${LEGACY_APK:-}"

export GC_VERSION_CODE=10
apk="$history/10/Gym-Coach-10.apk"
verify() { java -cp "$cp" "$pkg.ApkTool" verify "$out/name" normal "$1"; }
verify "$apk"
reject verify "$history/10/Gym-Coach-0.0.10.apk"
GC_VERSION_CODE=11
reject verify "$apk"
GC_VERSION_CODE=10
test_key "$out/other.p12"
"$tools/apksigner" sign --ks "$out/other.p12" --ks-pass "file:$GC_STORE_PASS_FILE" \
    --v4-signing-enabled false --out "$out/other.apk" "$apk"
reject verify "$out/other.apk"
grep -Fq 'APK signer mismatch' "$out/rejected.log"
cp "$apk" "$out/corrupt.apk"
printf 'corrupt' >> "$out/corrupt.apk"
reject verify "$out/corrupt.apk"
echo "Verified TEST builds 8–11, both update paths, signer continuity, history and failure cases"
if [ -n "$keep" ]; then
    # Keep the verified normal APK under rebuild.sh's fixed filename, without replacing it.
    node -e 'require("node:fs").linkSync(process.argv[1], process.argv[2])' "$apk" "$keep"
fi
