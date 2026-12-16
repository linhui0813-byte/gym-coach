# Back to preview 2.7.0 deployment

Hui approved the demonstrated feature and explicitly requested deployment in this conversation. That instruction authorized committing and pushing this exact change without another confirmation.

## Release

* Commit: 1c86c970861d7c08eb41dd1a05bc286148c991f7.
* Production: https://hui-gym-coach-routine.pages.dev/.
* Cloudflare deployment: aafef940-d97e-4e65-a85b-bc1af23ede62.
* Successful exact-commit Cloudflare Pages check: 128375212696.
* Six committed files: CHANGELOG.md, package.json, package-lock.json, src/styles.css, src/workout-workspace.js, tests/unit/workout-back-to-preview.test.js. Unrelated TDD Guardian plugin work remains outside this commit.

## Verification

The existing 466 unit, 408 integration and 37 Firebase results were still fresh for the unchanged source. The newly required push lane ran all 15 Chrome tests successfully with CI=1 (11.8 seconds). Total application checks: 926. Existing coverage gate passed; enforcement settings stayed off. Production-style CF_PAGES=1 CI=true npm run build passed.

After Cloudflare reported completed/success for the exact SHA, unauthenticated readback of all twelve release HTML/JS/CSS/catalog artifacts returned HTTP 200 with SHA-256 equality against the local build. Evidence: /tmp/gym-2.7.0-release-artifacts.json and /tmp/gym-2.7.0-live-artifacts.json.

Ego Browser TaskSpace 3 tested the public production URL at desktop 1280x900 and phone 390x844. Temporary browser-local samples verified replacing the prior preview, exact exercise order and names, keyboard reorder, Deselect, choosing a replacement card, naming and local save, and reload retaining both original and edited snapshots. Phone touch dragging changed the order correctly. Both layouts had no horizontal overflow; decoded illustrations and screenshots were inspected. The monitored event stream contained no application errors or exceptions. No online workout writes or sign-in actions occurred. The exact previous workout-storage value was restored and read back successfully; the temporary session backup was removed.

Screenshots: /tmp/gym-2.7.0-live-desktop.png, /tmp/gym-2.7.0-live-preview-desktop.png, /tmp/gym-2.7.0-live-mobile.png, /tmp/gym-2.7.0-live-preview-mobile.png.

Dedicated cleanup used the installed task.finish({keep:[]}) API: closedSpace true, p1 closed, zero unmanaged pages retained. Hui's separately retained local demo was left untouched.
