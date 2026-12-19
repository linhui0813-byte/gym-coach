# Flexible APK version names

## factory · 2026-12-20 00:00

Hui wants to choose or reuse a version name without a required format. Update the Android updater and release tooling so only the automatically increasing version code determines which build is newer. Show the verified name and build number so repeated names are clear.

Keep the existing GitHub update path working for older installations, including users who skip a transition release. Preserve signed metadata, APK identity and integrity checks, user-initiated installation with Android confirmation, and saved workouts.

Add automated coverage for flexible and repeated names, direct and skipped upgrades from 0.0.5, rejection of equal or lower codes, and failed verification. Document the release procedure. Test locally only; no publishing or production signing during build or review.
