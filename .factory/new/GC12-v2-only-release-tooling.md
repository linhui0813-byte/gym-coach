# Retire the legacy Android APK and update feed

## factory · 2026-12-20 21:19

Hui chose GC11 v2 only. Build 8 is the first v2-only release. Users on 0.0.7 and earlier update in place manually once; do not maintain a second APK or feed. Supersedes GC11’s old-client compatibility requirement.

Make the repository’s normal staging command, offline rebuild, tests and Android release guide agree: generate one signed Gym-Coach-N.apk and signed update-v2.txt for android-v0.0.N. Keep resources.txt private to APK staging and the independent catalog flow unchanged. Preserve the deployed v2 URLs, flexible and repeatable names, increasing build codes, signer and integrity checks, installer consent and workout storage. Remove obsolete compatibility variants, production v1 output and client-side fallback. Do not change published releases.

Continue the existing signed build-8 history without resetting it. Its seed.txt is the signed build-7 v1 feed (read-only historical input only), head.txt equals 8/update-v2.txt, and 8/ contains just Gym-Coach-8.apk, update-v2.txt and resources.txt. Verify the full history, lock and atomic advance. Support initialization from a trusted current v2 release, not rollback to an old seed. Cover 8 → 9 and skipped upgrades, equal/decreasing codes, repeated names, corrupted and missing history, concurrency and retry. Preserve the offline test APK contract and independent artwork import. Prove with disposable fixtures; no real release history, production credentials, publishing or phone installation during build or review. Android only on android/spike.
