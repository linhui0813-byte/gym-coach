# Sourced by build.sh and stage.sh. Callers provide private scratch space.
classpath="$out/host:$tools/lib/apksigner.jar"
prepare_signer() {
    javac -encoding UTF-8 -cp "$classpath" -d "$out/host" "$android/src/Update.java" \
        "$android/tools/FeedTool.java" "$android/tools/ApkTool.java"
    feed_tool
}

feed_tool() {
    java -cp "$classpath" io.github.linhui0813byte.gymcoach.FeedTool "$android/.." "$@"
}

apk_tool() {
    java -cp "$classpath" io.github.linhui0813byte.gymcoach.ApkTool "$@"
}
