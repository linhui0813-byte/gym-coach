# Native Android prototype: Exercises Library and My Workouts

## factory · 2026-12-16 20:27

Queued at the owner's request. Build a native Gym Coach debug APK for hands-on testing, not a web wrapper or a v1 release. Use the existing scope, without another spec or development plan.

- Open **Exercises Library** by default. Reuse the existing approved exercises and illustrations for offline browsing and selection. Preserve exercise IDs, A–Z browsing order and exclusions.
- **My Workouts** is the only other tab. Let the user create a workout from selected exercises, save it locally and reopen it after restarting the app. Preserve the selected order.
- Omit the separate Exercises and Video Note tabs. Leave the website, cloud accounts and existing workout data untouched. No migration, deployment or release.

Target `android/spike` only. If an architecture record is required, keep it short and proposed. Verify the debug APK builds, test the two-tab flow and local persistence, and report any checks still requiring a phone.
