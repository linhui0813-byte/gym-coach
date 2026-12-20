#!/bin/sh
set -eu
umask 077
[ "$#" -eq 3 ] || { [ "$#" -eq 5 ] && [ "$4" = --init-from ]; } || {
    echo "Usage: sh android/stage.sh NAME_FILE NOTES_FILE HISTORY [--init-from LATEST_SIGNED_UPDATE_V2_TXT]" >&2
    exit 1
}
android=$(CDPATH= cd "$(dirname "$0")" && pwd)
tools="${ANDROID_HOME:?}/build-tools/35.0.0"
out=$(mktemp -d "${TMPDIR:?}/stage.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
. "$android/tools/signing.sh"
prepare_signer
feed_tool "$@"
