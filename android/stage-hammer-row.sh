#!/bin/sh
# Catalog only. FeedTool authenticates the previous snapshot and creates fresh output.
set -eu
umask 077
if [ "$#" != 7 ] || [ "$1" = --first ]; then
    echo 'Expected previous signed catalog: sh android/stage-hammer-row.sh PREVIOUS NEW ENTRY PNG PIN_FILE VERSION COMMIT' >&2
    exit 1
fi
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
out=$(mktemp -d "${TMPDIR:?}/hammer-row.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
node "$android/hammer-row.mjs" "$out/baseline" "$out/payload" "$1" "$3" "$4" "$5" "$6" "$7"
. "$android/tools/signing.sh"
compile_signer
feed_tool --resources "$out/payload" "$2" "$1" "$out/baseline"
