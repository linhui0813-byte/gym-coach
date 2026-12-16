#!/bin/sh
set -eu
umask 077
[ "$#" -eq 3 ] || { echo "Usage: sh android/stage.sh APK NOTES_FILE FEED_DIRECTORY" >&2; exit 1; }
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
tools="${ANDROID_HOME:?}/build-tools/35.0.0"
out=$(mktemp -d "${TMPDIR:?}/stage.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
. "$android/tools/signing.sh"
prepare_signer
# Verify and stage the same private snapshot, even if another build replaces the input.
cp "$1" "$out/input.apk"
verify_apk "$out/input.apk"
feed_tool "$out/input.apk" "$2" "$3"
