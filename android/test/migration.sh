#!/bin/sh
set -eu
out=$(mktemp -d "${TMPDIR:?}/migration.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
javac -encoding UTF-8 -d "$out" src/WorkoutStore.java src/Update.java src/Resource*.java test/ResourceTest.java test/MigrationTest.java test/DeltaTest.java
java -Xmx1024m -cp "$out" io.github.linhui0813byte.gymcoach.MigrationTest "$out" "$@"
java -Xmx1024m -cp "$out" io.github.linhui0813byte.gymcoach.DeltaTest "$out" "$1"
