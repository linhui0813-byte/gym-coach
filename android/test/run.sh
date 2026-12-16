#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
javac --release 8 -encoding UTF-8 -d "$out" src/Coach.java src/WorkoutStore.java test/CoachTest.java
java -cp "$out" coach.spike.debug.CoachTest "$out"
