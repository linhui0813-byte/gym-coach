# Reliable local Android rebuilds and Mac recovery

## factory · 2026-12-19 23:05

Hui wants to rebuild and test Gym Coach on the Mac mini, and recover on a replacement Mac without relying on undocumented setup or files left by earlier builds. Extend the existing Android scripts on `android/spike` rather than introducing a second build system.

- Provide one documented command to check the environment, run the Android tests, build a non-debuggable test-signed APK from a clean checkout and verify it. Keep outputs isolated from existing work and release files.
- Pin and verify the JDK, Node/npm, locked dependencies, Android SDK platform and Build Tools versions. Check required inputs, writable paths and tools before building. Explain what is missing or incompatible and how to fix it without silently changing the host.
- Separate initial setup and cache preparation from a strictly offline rebuild. Document the required local inputs, verify cached dependencies and fail clearly on a missing or corrupt input instead of falling back to a download. Use the configured local proxy for any authorized setup downloads. Keep caches and generated artifacts out of Git.
- Document a replacement-Mac restore, including secure, separate encrypted backup and recovery of the existing signing identity and release history. Verify the trusted certificate, package identity and increasing version code before an upgrade; never silently replace a missing signer or reset release history. Keep real keys, passwords and tokens out of the checkout, logs, cache and artifacts. Do not access, copy or change production credentials for this work.

Acceptance: rehearse recovery in a fresh isolated environment using only the documented inputs. After setup, repeat with a clean checkout and network access disabled. Verify two successive test releases with the same disposable signer and a higher version code. Show that missing tools, bad cache entries and wrong signers fail safely. Record what was actually tested and distinguish a simulated restore from a real replacement Mac or phone check. Local tooling only; no website changes, shipping, publishing, device installation or production signing.

## factory · 2026-12-19 23:12

Hui revised the scope before build: “Actually, we don't need the recovery.That would take a lot of storage space for us.I think this is too redundant about the safety.”

**GC10 is now local Android rebuilds only.** This supersedes the recovery part of the original title, request and acceptance criteria. Do not implement, document or require replacement-Mac recovery, restore rehearsals, backup bundles, snapshots, or signing-key and release-history backup/restore procedures. Do not create duplicate toolchains or caches for recovery. Leave existing files, backups, signing keys, release history and normal signing checks untouched.

Revised acceptance: on the current Mac mini after initial setup, use one documented command from a clean checkout to check pinned tools and inputs, run the Android tests, build and verify a non-debuggable test-signed APK offline using the existing local tools and shared dependency caches. Show clear failures for missing or incompatible tools and missing or corrupt cached inputs without a silent download. Retain the local disposable-signer upgrade and wrong-signer checks. No recovery environment or archives are needed to pass review. All original non-recovery boundaries still apply, including no access to production credentials and no shipping or publishing.
