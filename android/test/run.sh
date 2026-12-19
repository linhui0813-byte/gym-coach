#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
javac --release 8 -encoding UTF-8 -d "$out" src/Coach.java src/WorkoutStore.java src/SavedRows.java src/RowDrag.java \
    test/CoachTest.java test/SavedWorkoutsTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.CoachTest "$out"
java -cp "$out" io.github.linhui0813byte.gymcoach.SavedWorkoutsTest "$out"
javac --release 8 -encoding UTF-8 -d "$out" src/Update.java test/UpdateTest.java test/FlexibleTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.FlexibleTest
java -cp "$out" io.github.linhui0813byte.gymcoach.UpdateTest
