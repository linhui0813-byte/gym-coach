#!/bin/sh
# Independent of APK generation, build code and the APK update feed. Never publishes.
set -eu
umask 077
if [ "$#" = 8 ] && [ "$3" = --leg-press ]; then
    [ "$1" != --first ] || { echo 'Leg press requires the previous signed catalog' >&2; exit 1; }
elif [ "$#" = 8 ] && [ "$3" = --scissor-pulldown ]; then
    [ "$1" != --first ] || { echo 'Pulldown requires the previous signed catalog' >&2; exit 1; }
elif [ "$#" = 12 ] && [ "$3" = --combined-back ]; then
    [ "$1" != --first ] || { echo 'Combined Back requires the previous signed catalog' >&2; exit 1; }
elif [ "$#" != 2 ]; then
    echo 'Usage: sh android/catalog-stage.sh PREVIOUS_SIGNED_FILE|--first NEW_FILE [--leg-press|--scissor-pulldown ENTRY PNG PIN_FILE VERSION COMMIT]' >&2
    echo '   or: sh android/catalog-stage.sh PREVIOUS_SIGNED_FILE NEW_FILE --combined-back VERSION ROW_ENTRY ROW_PNG ROW_PIN ROW_COMMIT PULL_ENTRY PULL_PNG PULL_PIN PULL_COMMIT' >&2
    exit 1
fi
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
out=$(mktemp -d "${TMPDIR:?}/catalog.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
if [ "$#" = 12 ]; then
    previous=$1 new=$2
    shift 3
    node "$android/combined-back.mjs" "$out/baseline" "$out/payload" "$previous" "$@"
    set -- "$new" "$previous" "$out/baseline"
elif [ "$#" = 8 ] && [ "$3" = --scissor-pulldown ]; then
    node "$android/scissor-pulldown.mjs" "$out/baseline" "$out/payload" "$1" "$4" "$5" "$6" "$7" "$8"
    set -- "$2" "$1" "$out/baseline"
elif [ "$#" = 8 ]; then
    node "$android/catalog.mjs" "$out/baseline" "$out/payload" "$3" "$4" "$5" "$6" "$7" "$8"
    set -- "$2" "$1" "$out/baseline"
else
    node "$android/catalog.mjs" "$out/assets" "$out/payload" light
    set -- "$2" "$1"
fi
. "$android/tools/signing.sh"
compile_signer
feed_tool --resources "$out/payload" "$@"
