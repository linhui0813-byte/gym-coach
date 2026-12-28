#!/bin/sh
# Disposable rehearsal only. Never pass operator inputs into this test.
set -eu
umask 077
root=$(pwd -P)
out=$(mktemp -d "${TMPDIR:?}/delivery.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
export TMPDIR=$out HOME=$out GC_KEYSTORE=$out/test.p12 GC_STORE_PASS_FILE=$out/password
unset GH_TOKEN GITHUB_TOKEN GC_PACKAGING
node -p 'require("crypto").randomBytes(24).toString("hex")' > "$out/password"
keytool -genkeypair -keystore "$GC_KEYSTORE" -storetype PKCS12 -storepass:file "$out/password" -alias gymcoach -keyalg RSA -keysize 2048 -validity 2 -dname 'CN=TEST ONLY' -noprompt
keytool -exportcert -keystore "$GC_KEYSTORE" -storepass:file "$out/password" -alias gymcoach -file "$out/test.der"
GC_SIGNER_SHA256=$(shasum -a 256 "$out/test.der" | cut -d' ' -f1); export GC_SIGNER_SHA256
pkg=io.github.linhui0813byte.gymcoach
cp="$out/classes:$ANDROID_HOME/build-tools/35.0.0/lib/apksigner.jar"
mkdir -p "$out/history/8"
printf '0.0.8' > "$out/name"; printf 'Disposable' > "$out/notes"
GC_VERSION_CODE=8 sh android/build.sh --release "$out/history/8/Gym-Coach-8.apk" "$out/name"
unzip -p "$out/history/8/Gym-Coach-8.apk" assets/resources.txt > "$out/history/8/resources.txt"
javac -encoding UTF-8 -cp "$cp" -d "$out/classes" android/src/Update.java android/src/ResourceManifest.java android/tools/FeedTool.java android/tools/ApkTool.java android/test/ReleaseTest.java
java -cp "$cp" "$pkg.ReleaseTest" "$out"
cp "$out/seed7" "$out/history/seed.txt"; cp "$out/history/8/update-v2.txt" "$out/history/head.txt"
git clone --bare --local --no-hardlinks -q "$root" "$out/mirror"
sha=$(git rev-parse HEAD)
node android/delivery/rehearse.mjs "$out" "$sha"
cmp "$out/history/head.txt" "$out/history/9/update-v2.txt"
test ! -e "$out/history/10"
