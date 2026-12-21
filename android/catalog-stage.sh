#!/bin/sh
# Independent of APK generation, build code and the APK update feed. Never publishes.
set -eu
umask 077
[ "$#" = 2 ] || { echo 'Usage: sh android/catalog-stage.sh PREVIOUS_SIGNED_FILE|--first NEW_FILE' >&2; exit 1; }
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
out=$(mktemp -d "${TMPDIR:?}/catalog.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
. "$android/tools/signing.sh"
compile_signer
node "$android/catalog.mjs" "$out/assets" "$out/payload" light
feed_tool --resources "$out/payload" "$2" "$1"
