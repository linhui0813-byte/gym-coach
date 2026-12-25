#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d "${TMPDIR:?}/test.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
javac --release 8 -encoding UTF-8 -d "$out" src/Coach.java src/WorkoutStore.java src/SavedRows.java src/RowDrag.java \
    test/CoachTest.java test/SavedWorkoutsTest.java test/ClassicTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.CoachTest "$out"
java -cp "$out" io.github.linhui0813byte.gymcoach.SavedWorkoutsTest "$out"
java -cp "$out" io.github.linhui0813byte.gymcoach.ClassicTest "$out"
javac --release 8 -encoding UTF-8 -d "$out" src/Update.java test/UpdateTest.java test/FlexibleTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.FlexibleTest
java -cp "$out" io.github.linhui0813byte.gymcoach.UpdateTest
javac --release 8 -encoding UTF-8 -cp "$out" -d "$out" src/Resource*.java src/UpdateInfo.java
javac -encoding UTF-8 -cp "$out" -d "$out" test/ResourceTest.java test/UpdateInfoTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.UpdateInfoTest
java -cp "$out" io.github.linhui0813byte.gymcoach.ResourceTest "$out"
javac --release 8 -encoding UTF-8 -cp "$out" -d "$out" src/DraftStore.java test/DraftTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.DraftTest "$out"
javac -encoding UTF-8 -cp "$out" -d "$out" test/ResourceHttpTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.ResourceHttpTest
javac --release 8 -encoding UTF-8 -cp "$out" -d "$out" src/CatalogPolicy.java test/CatalogPolicyTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.CatalogPolicyTest "$out"
javac --release 8 -encoding UTF-8 -cp "$out" -d "$out" src/CatalogSync.java
javac -encoding UTF-8 -cp "$out" -d "$out" test/CatalogSyncTest.java
java -cp "$out" io.github.linhui0813byte.gymcoach.CatalogSyncTest "$out"
javac --release 8 -encoding UTF-8 -cp "$out" -d "$out" test/PolicyRestart.java
event() { java -cp "$out" io.github.linhui0813byte.gymcoach.PolicyRestart "$out/reboot" "$@"; }
event 0 offline false
event 300000 success true
event 86699999 success false
event 86700000 failure true
event 88499999 success false
event 88500000 abandon true
event 90300000 offline false
event 90300000 success true
echo 'Deadlines survived separate JVMs, including exit during a check'
