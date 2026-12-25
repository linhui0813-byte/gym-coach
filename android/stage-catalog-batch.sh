#!/bin/sh
# Catalog only. Never bootstraps, updates the bundled seed or publishes.
set -eu
umask 077
if [ "$#" != 6 ] || [ "$1" = --first ]; then
    echo 'Usage: sh android/stage-catalog-batch.sh PREVIOUS_SIGNED NEW_FILE|--dry-run SELECTION SELECTION_SHA256 CANDIDATES PNG_DIR' >&2
    exit 1
fi
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
if [ "$2" = --dry-run ]; then
    exec node "$android/catalog-batch.mjs" --dry-run "$1" "$3" "$4" "$5" "$6"
fi
out=$(mktemp -d "${TMPDIR:?}/catalog-batch.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
node "$android/catalog-batch.mjs" "$out" "$1" "$3" "$4" "$5" "$6"
. "$android/tools/signing.sh"
compile_signer
feed_tool --resources "$out/payload" "$out/signed" "$out/previous" "$out/baseline"
# Expose only the finished file. Hard-link creation is atomic and never replaces a name.
node -e 'require("node:fs").linkSync(process.argv[1], process.argv[2])' -- "$out/signed" "$2"
