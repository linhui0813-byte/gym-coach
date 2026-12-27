# Gym Coach for Android

Build a gym routine, arrange the exercises and save it on your phone. Gym Coach
is a native Android app, not a training log. It works offline after the initial
illustration download. No account is required.

**[Download the signed APK](https://github.com/linhui0813-byte/gym-coach/releases/latest)** · Android 8.0 (API 26) or newer

## Screenshots

<p align="center">
  <a href="docs/screenshots/exercise-library.jpg"><img src="docs/screenshots/exercise-library.jpg" width="30%" alt="Exercise Library filtered to Back, with eight exercises selected"></a>
  <a href="docs/screenshots/my-workouts.jpg"><img src="docs/screenshots/my-workouts.jpg" width="30%" alt="My Workouts showing four saved routines and their exercise counts"></a>
  <a href="docs/screenshots/workout-exercises.jpg"><img src="docs/screenshots/workout-exercises.jpg" width="30%" alt="A saved workout expanded to show eight exercises and Open in preview"></a>
</p>

Tap an illustration in the app to see the equipment and highlighted muscles.

<p align="center">
  <a href="docs/screenshots/shoulder-press.jpg"><img src="docs/screenshots/shoulder-press.jpg" width="30%" alt="Plate-loaded shoulder press with the deltoids and triceps highlighted"></a>
  <a href="docs/screenshots/lat-pulldown.jpg"><img src="docs/screenshots/lat-pulldown.jpg" width="30%" alt="Plate-loaded unilateral lat pulldown with the lats and biceps highlighted"></a>
</p>

## Using Gym Coach

1. In **Library**, browse by muscle group. Tap an illustration for details or **+** to select an exercise.
2. Open **Preview workout**. Drag exercises into order, undo a move or removal, then save a named workout.
3. In **My Workouts**, expand a routine to see its exercises. **Open in preview** lets you reuse it without editing the original.

Workouts and drafts are stored on the device. **Do not uninstall or clear app data to update.**
Use **⋮ → Check for Updates** for the app and confirm installation in Android.
For very old versions, see [the one-time upgrade instructions](android/README.md#one-time-manual-update-from-007-or-earlier).

Use **⋮ → Refresh Exercise Library** to check for new exercises immediately.
Once set up, the app also checks when opened or brought to the foreground,
normally at most once every 24 hours. It verifies the signed catalog, fetches
only the illustrations it needs and keeps the previous library on failure.

## Building from source

Use a **full Git clone** of this Android branch, not a source ZIP or shallow
checkout. The build verifies approved PNGs against a pinned historical commit.
The Android SDK and JDK compile the Java app; Node.js validates catalog data and
runs host tests. There is no web server or JavaScript runtime in the APK.

**Test APK:** follow [one-time setup](android/README.md#one-time-setup) for the
pinned SDK, JDK, Node and npm cache. From a clean checkout **without** `node_modules`:

```sh
sh android/rebuild.sh
```

This runs offline and prints the path to a disposable test APK. Its signer is
not the release signer. It cannot update a real installation or authenticate the
production catalog. Use an isolated test profile, not your personal workouts.

**Development checks:** in a separate checkout, use Node 22.20.0, npm 10.9.3,
JDK 21 on `PATH` and an absolute writable `TMPDIR` outside the checkout.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
```

`npm test` runs source validation, Android JVM tests and catalog tests.
`npm run build` assembles and validates the Android **catalog seed** in temporary
storage, not an APK. See [Android build and release instructions](android/README.md)
for toolchain tests, signing, update verification and migration.

## Repository layout

| Path | Contents |
| --- | --- |
| [android/src](android/src), [android/res](android/res) | Java app, layouts built in code, resources and local storage |
| [android/test](android/test), [tests](tests) | Native behavior, upgrade, catalog and validation tests |
| [android/tools](android/tools) | Build environment checks, APK and signed feed tooling |
| [content](content), [data/routines](data/routines), [schema](schema) | Reviewed records, source IDs, illustration registry, assets and exclusions |
| [scripts](scripts), [src](src) | Host-side source validators, exercise identity and taxonomy |

### Generated data

The APK seed and live catalog have separate histories. Build 11 ships with 98
starter entries; catalog revision 3 contains 100. A newer catalog can add or
correct exercises without rebuilding the APK. Never reset it to the seed.
See [artwork requirements](docs/exercise-illustrations.md), [catalog batches](android/catalog-batches.md)
and [architecture decisions](docs/decisions/README.md).

## License

- **Software:** the project's original Android code, build tools, tests and
  associated documentation are under the [MIT License](LICENSE). Keep the
  copyright and license notice when redistributing them.
- **Exercise illustrations:** [CC BY 4.0](LICENSES/CC-BY-4.0.txt) for the
  [listed drawings](content/ILLUSTRATIONS.md). That page includes a sample credit.
- **Brand:** rights in the Gym Coach name, logo and [app icon](android/res/drawable/coach.xml)
  are reserved. Neither license grants trademark rights or permission to present
  a fork as an official Gym Coach release. You may identify the project for attribution.

These grants do not cover source videos, reference material or routine and
catalog records. Third-party components retain their own terms, including
[TDD Guardian (ISC)](.codex/plugins/tdd-guardian-for-codex/LICENSE).
