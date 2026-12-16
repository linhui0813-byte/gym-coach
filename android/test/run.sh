#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d "${TMPDIR:?}/test.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
javac --release 8 -encoding UTF-8 -d "$out" src/Coach.java src/WorkoutStore.java test/CoachTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.CoachTest "$out"
javac --release 8 -encoding UTF-8 -d "$out" src/Update.java test/UpdateTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.UpdateTest
