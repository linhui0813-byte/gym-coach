#!/bin/sh
# Disposable rehearsal only. Never pass operator inputs into this test.
set -eu
umask 077
root=$(pwd -P)
out=$(mktemp -d "${TMPDIR:?}/delivery.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
out=$(cd "$out" && pwd -P)
export TMPDIR=$out HOME=$out
unset GH_TOKEN GITHUB_TOKEN GC_PACKAGING GC_KEYSTORE GC_STORE_PASS_FILE

# Simulate independent provisioning once, before creating the test identity.
# Neither the Java sources nor the test harness classes belong in the install.
mkdir -p "$out/provision/classes" "$out/install" "$out/test-classes"
signer="$ANDROID_HOME/build-tools/35.0.0/lib/apksigner.jar"
cp android/src/Update.java android/src/ResourceManifest.java android/tools/FeedTool.java \
    android/tools/ApkTool.java android/delivery/Delivery.java "$out/provision/"
(
    cd "$out/provision"
    javac -proc:none -encoding UTF-8 -cp "$signer" -d classes \
        Update.java ResourceManifest.java FeedTool.java ApkTool.java Delivery.java
    jar --create --file host.jar --no-manifest -C classes .
)
# Fixture approval only. The real supervisor must never trust locally measured pins.
toolpin=$(node --input-type=module -e '
  import {toolDigest} from "./android/delivery/installed.mjs";
  console.log(toolDigest({jdk:process.env.JAVA_HOME,sdk:process.env.ANDROID_HOME}));')
pin=$(shasum -a 256 "$out/provision/host.jar" | cut -d' ' -f1)
cp "$out/provision/host.jar" android/delivery/package.mjs android/delivery/release.mjs \
    android/delivery/installed.mjs android/delivery/rehearse.mjs android/delivery/ci.mjs \
    android/delivery/controller.mjs android/delivery/reservation.mjs android/delivery/policy.mjs \
    android/delivery/ship-ci.yml.in android/delivery/bridge-smoke.mjs "$out/install/"
rm -rf "$out/provision"
cp="$out/install/host.jar:$signer"
javac -proc:none -encoding UTF-8 -cp "$cp" -d "$out/test-classes" android/test/ReleaseTest.java

export GC_KEYSTORE=$out/test.p12 GC_STORE_PASS_FILE=$out/password
node -p 'require("crypto").randomBytes(24).toString("hex")' > "$out/password"
keytool -genkeypair -keystore "$GC_KEYSTORE" -storetype PKCS12 -storepass:file "$out/password" -alias gymcoach -keyalg RSA -keysize 2048 -validity 2 -dname 'CN=TEST ONLY' -noprompt
keytool -exportcert -keystore "$GC_KEYSTORE" -storepass:file "$out/password" -alias gymcoach -file "$out/test.der"
GC_SIGNER_SHA256=$(shasum -a 256 "$out/test.der" | cut -d' ' -f1); export GC_SIGNER_SHA256
pkg=io.github.linhui0813byte.gymcoach
# Bootstrap fixture 8 with the existing offline test build, not the publisher.
mkdir -p "$out/history/8"
printf '0.0.8' > "$out/name"; printf 'Disposable' > "$out/notes"
GC_VERSION_CODE=8 sh android/build.sh --release "$out/history/8/Gym-Coach-8.apk" "$out/name"
unzip -p "$out/history/8/Gym-Coach-8.apk" assets/resources.txt > "$out/history/8/resources.txt"
java -cp "$out/test-classes:$cp" "$pkg.ReleaseTest" "$out"
cp "$out/seed7" "$out/history/seed.txt"; cp "$out/history/8/update-v2.txt" "$out/history/head.txt"
git clone --bare --local --no-hardlinks -q "$root" "$out/mirror"
sha=$(git rev-parse HEAD)
# A real symlink blob, only in a dangling commit in the disposable mirror.
bad=$(
    cd "$out/mirror"
    export GIT_INDEX_FILE="$out/test-index"
    git read-tree "$sha"
    link=$(printf 'Update.java' | git hash-object -w --stdin)
    git update-index --add --cacheinfo 120000 "$link" android/src/Alias.java
    tree=$(git write-tree)
    git -c user.name=Test -c user.email=test@example.invalid commit-tree "$tree" -p "$sha" -m 'Test symlink input'
)
cd "$out/install"
node rehearse.mjs "$out" "$sha" "$bad" "$pin" "$toolpin"
cmp "$out/history/head.txt" "$out/history/9/update-v2.txt"
test ! -e "$out/history/10"
