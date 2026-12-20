# Catalog-only staging needs just the JDK. APK callers also supply the SDK tools.
classpath="$out/host"
compile_signer() {
    javac -encoding UTF-8 -cp "$classpath" -d "$out/host" "$android/src/Update.java" \
        "$android/src/ResourceManifest.java" "$android/tools/FeedTool.java" "$@"
}

prepare_signer() {
    classpath="$classpath:$tools/lib/apksigner.jar"
    compile_signer "$android/tools/ApkTool.java"
    feed_tool
}

feed_tool() {
    java -cp "$classpath" io.github.linhui0813byte.gymcoach.FeedTool "$android/.." "$@"
}

apk_tool() {
    java -cp "$classpath" io.github.linhui0813byte.gymcoach.ApkTool "$@"
}
