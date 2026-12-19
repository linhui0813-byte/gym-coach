#!/bin/sh
# Deliberately restricted to a disposable, preconfigured 360 dp API 35 emulator.
# Start with light installed, an offline populated library, All at the top and no selection.
set -eu
[ "$#" = 3 ] || { echo 'Usage: sh android/test/offline-upgrade.sh emulator-N USER_ID NEXT_TEST_APK' >&2; exit 1; }
case "$1" in emulator-[0-9]*) ;; *) exit 1;; esac
serial=$1; user=$2; next=$3
app=io.github.linhui0813byte.gymcoach
adbtest() { adb -s "$serial" "$@"; }
[ "$(adbtest shell getprop ro.kernel.qemu)" = 1 ]
[ "$(adbtest shell am get-current-user)" = "$user" ]
[ "$(adbtest shell settings get global airplane_mode_on)" = 1 ]
[ "$(adbtest shell wm size)" = 'Physical size: 720x1600' ]
[ "$(adbtest shell wm density)" = 'Physical density: 320' ]
ui() { adbtest exec-out uiautomator dump /dev/tty; }
initial=$(ui)
printf '%s' "$initial" | grep -Fq 'All (98)'
printf '%s' "$initial" | grep -Fq 'Barbell back squat'
if printf '%s' "$initial" | grep -Fq 'Preview workout'; then exit 1; fi
adbtest shell input tap 621 919
selected() { ui | grep -Fq '1 selected'; }
launch() { adbtest shell am start --user "$user" -W -n "$app/.CoachActivity"; selected; }
selected
adbtest shell am force-stop --user "$user" "$app"
launch
adbtest install -r --user "$user" "$next"
launch
echo 'Draft survived foreground process death and APK replacement'
