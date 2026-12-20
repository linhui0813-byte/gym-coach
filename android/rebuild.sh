#!/bin/sh
# Run from the project root. Nothing in the caller's signing environment is needed.
set -eu
umask 077
fail() { echo "$*" >&2; exit 1; }
[ "$#" -eq 0 ] || fail "Usage: sh android/rebuild.sh"
for input in package.json package-lock.json android/AndroidManifest.xml android/vitest.config.mjs \
    android/test/run.sh android/test/pair.sh; do
    [ -s "$input" ] && [ -r "$input" ] || fail "Missing or unreadable $input. Run from a complete checkout."
done
[ ! -e node_modules ] && [ ! -L node_modules ] || fail "Use a clean checkout without node_modules"
[ -w . ] || fail "Use a writable checkout for the temporary node_modules link"
[ "$(env -i PATH="$PATH" node --version)" = v22.20.0 ] || fail "Put Node 22.20.0 on PATH"
case ${TMPDIR-} in /*) ;; *) fail "Set TMPDIR to an absolute writable directory" ;; esac
TMPDIR=$(cd -P "$TMPDIR" && pwd -P) || fail "Set TMPDIR to an existing directory"
case "$TMPDIR/" in "$(pwd -P)/"*) fail "Set TMPDIR outside the checkout" ;; esac
export TMPDIR
result=$(mktemp -d "$TMPDIR/gc-test.XXXXXXXX") || fail "Check mktemp and write access to TMPDIR"
work=
cleanup() {
    if [ -n "$work" ] && [ -L node_modules ] && [ "$(readlink node_modules)" = "$work/install/node_modules" ]; then
        rm node_modules
    fi
    if [ -n "$result" ]; then rm -rf "$result"; fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
work=$(mktemp -d "$result/work.XXXXXXXX")
# Use a fresh home and only the explicitly selected tools and dependency source.
env -i PATH="${JAVA_HOME-}/bin:$PATH" JAVA_HOME="${JAVA_HOME-}" ANDROID_HOME="${ANDROID_HOME-}" \
    GC_NPM_CACHE="${GC_NPM_CACHE-}" HOME="$work" TMPDIR="$work" \
    XDG_CACHE_HOME="$work/cache" XDG_CONFIG_HOME="$work/config" \
    XDG_DATA_HOME="$work/data" XDG_STATE_HOME="$work/state" \
    npm_config_cache="$work/npm" npm_config_offline=true npm_config_update_notifier=false \
    npm_config_globalconfig="$work/global.npmrc" node android/tools/rebuild.mjs
apk=Gym-Coach-TEST-ONLY-0.0.2.apk
mv "$work/$apk" "$result/$apk"
rm -rf "$work"
echo "Verified TEST ONLY (do not distribute) $result/$apk"
result=
