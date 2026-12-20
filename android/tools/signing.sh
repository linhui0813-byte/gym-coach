# Sourced by build.sh and stage.sh. Callers provide private scratch space.
compile_signer() {
    javac -encoding UTF-8 -d "$out/host" "$android/src/Update.java" "$android/src/ResourceManifest.java" "$android/tools/FeedTool.java"
}

prepare_signer() {
    compile_signer
    feed_tool
}

feed_tool() {
    java -cp "$out/host" io.github.linhui0813byte.gymcoach.FeedTool "$android/.." "$@"
}

verify_apk() {
    "$tools/apksigner" verify --verbose --print-certs "$1" > "$out/verification"
    grep -Fxq 'Number of signers: 1' "$out/verification" &&
        grep -Fxq "Signer #1 certificate SHA-256 digest: $GC_SIGNER_SHA256" "$out/verification" ||
        { echo "APK signer mismatch" >&2; exit 1; }
    "$tools/aapt2" dump badging "$1" > "$out/badging"
    grep -q "^package: name='io\.github\.linhui0813byte\.gymcoach' versionCode='$GC_VERSION_CODE' versionName='0\.0\.$GC_VERSION_CODE' " "$out/badging" ||
        { echo "APK identity mismatch" >&2; exit 1; }
    "$tools/aapt2" dump xmltree --file AndroidManifest.xml "$1" > "$out/tree"
    if grep -Eq ':(versionCodeMajor|debuggable|testOnly)\(' "$out/tree"; then exit 1; fi
}
