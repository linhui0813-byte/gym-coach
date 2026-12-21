#!/bin/sh
# Direct and skipped v2 upgrades. Never use a persistent signer or feed.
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
export GC_PACKAGING=light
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
javac -encoding UTF-8 -cp "$cp" -d "$out/classes" \
    src/Update.java src/ResourceManifest.java tools/FeedTool.java tools/ApkTool.java test/ReleaseTest.java
history="$out/history"
printf '%s' '@string/hi $() / "two" \n ? 💪 健身  ' > "$out/name"
printf 'First line\nSecond line 💪' > "$out/notes"
stage() { sh stage.sh "$out/name" "$out/notes" "$history" "$@"; }
# Recreate the deployed layout independently of the staging command.
mkdir -p "$history/8"
GC_VERSION_CODE=8 GC_PACKAGING=bridge sh build.sh --release "$history/8/Gym-Coach-8.apk" "$out/name"
unzip -p "$history/8/Gym-Coach-8.apk" assets/resources.txt > "$history/8/resources.txt"
java -cp "$cp" "$pkg.ReleaseTest" "$out"
cp "$out/seed7" "$history/seed.txt"
cp "$history/8/update-v2.txt" "$history/head.txt"
# Reuse compiled host tools for the negative cases. Exercise stage.sh for actual advances.
probe() { java -cp "$cp" "$pkg.FeedTool" .. "$out/name" "$out/notes" "$history" "$@"; }
check_release() {
    node test/staged.mjs "$out" "$1"
    java -cp "$cp" "$pkg.ReleaseTest" "$out" "$1"
}
check_release 8
cp "$history/head.txt" "$out/current"
reject env GC_STORE_PASS_FILE= sh stage.sh "$out/name" "$out/notes" "$history"
reject env GC_SIGNER_SHA256=$(printf '%064d' 0) sh stage.sh "$out/name" "$out/notes" "$history"
grep -Fq 'Wrong signer' "$out/rejected.log"
reject sh build.sh
reject sh build.sh --persistent "$out/invalid.apk"
reject sh build.sh --release "$out/invalid.apk" "$out/name" legacy
reject env GC_VERSION_CODE=0 sh build.sh --release "$out/invalid.apk" "$out/name"
reject env GC_VERSION_CODE=7 sh build.sh --release "$out/invalid.apk" "$out/name"
test ! -e "$out/invalid.apk"
reject stage --init-from "$out/current"
( history="$out/missing"
  reject stage
  cp "$out/current" "$out/bad"
  printf 'corrupt' >> "$out/bad"
  for seed in seed6 seed7 seed8 early bad absent; do
      reject probe --init-from "$out/$seed"
      test ! -e "$history"
  done
)
mkdir "$history/.staging"
touch "$history/.staging/owner"
reject stage
test -f "$history/.staging/owner"
mv "$history/.staging" "$out/held"
mv "$history/8" "$out/saved"
reject probe
cp "$out/seed7" "$history/head.txt"
reject probe # Even a signed 7 seed alone must never bootstrap build 8.
cp "$out/current" "$history/head.txt"
mv "$out/saved" "$history/8"
for file in seed.txt head.txt 8/update-v2.txt 8/resources.txt 8/Gym-Coach-8.apk; do
    mv "$history/$file" "$out/saved"
    reject probe
    printf 'damaged' > "$history/$file"
    reject probe
    mv "$out/saved" "$history/$file"
done
cp "$out/seed8" "$history/seed.txt"
reject probe
cp "$out/seed6" "$history/seed.txt"
reject probe
cp "$out/seed7" "$history/seed.txt"
cp "$out/seed8" "$history/head.txt"
reject probe
cp "$out/current" "$history/head.txt"
cp "$out/seed8" "$history/8/update.txt"
reject probe
mv "$history/8/update.txt" "$out/extra"
mv "$history/8/resources.txt" "$out/catalog"
ln -s "$out/catalog" "$history/8/resources.txt"
reject probe
mv "$history/8/resources.txt" "$out/link"
cp "$out/other-catalog" "$history/8/resources.txt"
reject probe
grep -q 'APK catalog mismatch' "$out/rejected.log"
mv "$out/catalog" "$history/8/resources.txt"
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
cmp "$history/head.txt" "$history/9/update-v2.txt"
cmp "$out/seed7" "$history/seed.txt"
check_release 9
cp "$out/other-catalog" "$history/9/resources.txt"
reject probe
grep -q 'Invalid or incompatible illustration manifest' "$out/rejected.log"
cp "$history/8/resources.txt" "$history/9/resources.txt"
printf '%s' '0.0.1' > "$out/name"

# Race a second writer against the first while the real builder holds the lock.
stage &
owner=$!
while [ ! -d "$history/.staging/release" ] && kill -0 "$owner" 2>/dev/null; do sleep 0.05; done
contender=0
probe > "$out/rejected.log" 2>&1 || contender=$?
wait "$owner"
test "$contender" -ne 0
grep -q 'FileAlreadyExistsException: .*\.staging' "$out/rejected.log"
check_release 10
cmp "$out/seed7" "$history/seed.txt"
cmp "$out/current" "$history/8/update-v2.txt"
cp "$history/head.txt" "$out/head10"
cp "$out/different" "$history/head.txt"
reject probe # Valid signature and code, different release.
cp "$out/current" "$history/head.txt"
reject probe
mv "$out/head10" "$history/head.txt"
mv "$history/9" "$out/gap"
reject probe
mkdir "$history/11"
reject probe # Correct number of entries, wrong range.
rmdir "$history/11"
mv "$out/gap" "$history/9"
mkdir "$history/11"
reject probe # Interrupted advance: directory present, head not advanced.
rmdir "$history/11"
mv "$history/8/update-v2.txt" "$out/old"
cp "$history/9/update-v2.txt" "$history/8/update-v2.txt"
reject probe # An earlier directory is still verified on every run.
mv "$out/old" "$history/8/update-v2.txt"

# A new history needs the current signed v2 feed. Retry after a failed first build.
( history="$out/later"
  seed="$out/history/10/update-v2.txt"
  (export GC_PACKAGING=invalid; reject stage --init-from "$seed")
  grep -q 'Unknown packaging mode' "$out/rejected.log"
  cmp "$seed" "$history/seed.txt"
  cmp "$history/seed.txt" "$history/head.txt"
  cp "$out/different" "$history/head.txt"
  reject probe # The initial head must exactly match the retained seed.
  cp "$out/seed7" "$history/head.txt"
  reject probe
  cp "$seed" "$history/head.txt"
  stage
  cmp "$history/head.txt" "$history/11/update-v2.txt"
  cmp "$history/seed.txt" "$seed"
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

export GC_VERSION_CODE=10
apk="$history/10/Gym-Coach-10.apk"
verify() { java -cp "$cp" "$pkg.ApkTool" verify "$out/name" "$1"; }
verify "$apk"
reject java -cp "$cp" "$pkg.ApkTool" verify "$out/notes" "$apk"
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
echo "Verified TEST builds 8–11, v2 direct and skipped upgrades, signer continuity, history and failure cases"
sh test/migration.sh "$history/8/Gym-Coach-8.apk" "$history/9/Gym-Coach-9.apk" "$out/test.der" "${LEGACY_APK:-}"
if [ -n "$keep" ]; then
    # Keep the verified build 10 APK under rebuild.sh's fixed filename, without replacing it.
    node -e 'require("node:fs").linkSync(process.argv[1], process.argv[2])' "$apk" "$keep"
fi
