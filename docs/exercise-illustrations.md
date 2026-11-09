# Exercise illustrations

Version 2.7.5 contains ninety-eight illustrations on the normal
`#exercise-library` route. Hui approved the initial eleven on 2026-11-02,
six additional drawings and a thirty-drawing batch on 2026-11-03, and twenty-five
additional drawings on 2026-11-05, followed by six source-exercise additions
and the revised single-leg leg press on 2026-11-07, and seventeen additional
illustrations on 2026-11-08 and six additional illustrations on 2026-11-09. It uses
the existing Preview, Save workout,
My Workouts and Google account sync. Existing IDs, the version-1 personal-workout
envelope and `gym-coach.workouts.v1` remain stable. Standalone illustrations
remain separate from the reviewed routine catalog and its Exercises and Video
notes pages.

Implementation scope and status: [production integration plan](../plans/exercise-library-production-2.6.0.md).
Accepted architecture: [ADR 0032](decisions/0032-add-approved-exercise-illustrations.md).

Hui approved the corrected Plate-loaded standing lateral raise drawing on
2026-11-08. Its machine follows Hui's reference video `PpFtW-xQ6SA`; the original
historical source reference remains unchanged. Grok scored the replacement 91/100.
The private approval record binds the drawing-only demo to preview digest
`06e83b114ad134bb6333e3a882f86a0e5eee5f01f529b6244f49d828f83209f5`.

## Browsing order

Exercises library shows cards in English A–Z order by exercise name, ignoring
case. This applies to All, every body region and every muscle subgroup. Sort a
copy of the validated display entries when rendering; do not reorder the approved
registry or rewrite exercise IDs, current selections or saved workouts.

Verify this behavior with `tests/unit/production-illustration-library.test.js`
and desktop/390 CSS-pixel QA. Check alphabetical order after changing regions,
subgroups and clearing filters, and confirm that Preview and Save/reload retain
the order in which the user selected exercises.

## Drawing-only demos

When showing Hui new illustration work, show only the new or corrected drawings
in the current request. Do not show existing library cards or unrelated exercises.
A single correction has a one-drawing demo; a batch demo contains only that batch's
new drawings. This applies to local demo pages, screenshots and handoffs.

Build and check the complete production library privately. The drawing-only demo
uses the exact candidate PNG bytes from that build, with its displayed target IDs
and image hashes bound to the same preview digest. Approval covers the displayed
new or corrected drawings. Preserve unchanged baseline entries and verify their
hashes separately. Review, publication and deployment requirements still apply.

## Exercise blacklist

`content/exercise-blacklist.json` records Hui's exclusions by permanent exercise
ID, name, known aliases, decision date and reason. Check it before proposing,
reserving, researching or drawing any new or resumed candidate. Exclude equivalent
movements even when their camera angle, equipment wording or allocated ID differs;
ask Hui if equivalence is uncertain. Only Hui may remove an exclusion.

On 2026-11-07, Hui blacklisted Standing cable pull-through, ID
`spike-290ac902-a167-4425-bf68-da599a249a98`. Normal builds, content validation and
private preview builds validate the existing registry approval first, then omit
blacklisted IDs and normalized names/aliases from display and generated media.
Malformed exclusion data blocks the build. The blacklist can only remove entries;
it grants no publication approval and adds no fields to the public display format.

Hui also blacklisted Bodyweight squat (`spike-363da65b-5909-4306-9699-90e76be18b76`)
and Floor dumbbell chest fly (`spike-110a6614-2fb1-452d-8f35-0fa9213f4ef9`) on
2026-11-07. Their cards and public images are excluded, and their retired image
directories redirect to Exercises library.

On 2026-11-08, Hui also blacklisted eight pending batch movements: Incline
dumbbell squeeze press, Decline barbell bench press, Seated cable pec fly,
Chest-supported incline dumbbell rear-delt fly, Pike push-up, Barbell front
squat, Nordic hamstring curl, and Side-lying banded clamshell. Their permanent
IDs and aliases are in the blacklist. These candidates were never adopted;
their original images and review history remain private, and future batches
must exclude equivalent movements. The eight excluded candidates remain outside
the approved registry.

On 2026-11-09, Hui approved six drawings from the next batch and blacklisted its
other eighteen displayed movements and known aliases. Those eighteen candidates
remain private and outside the approved registry.

The approved registry has 101 entries, with historical PNGs retained as approval
history. The generated library contains ninety-eight cards after excluding
the three previously approved movements on the blacklist.
Existing personal workouts are not rewritten; a saved reference to the removed
standalone exercise uses the existing unavailable-exercise behavior.

## Data per exercise ID

The versioned display source is `content/exercise-illustrations.json`. Each
entry has `id`, `name`, `equipment`, one `classification` containing exact
`sourceName`, primary `group` and nullable `subgroup`, `muscles` for required
highlights, and `image` with its local public path and full SHA-256 hash.
Source IDs retain the current routine/block/exercise tuple. Standalone IDs
retain their existing `spike-` UUID; the prefix is an identity, not a feature flag.

The private record keeps references, observed source excerpts/timestamps,
creator influence and likes where applicable, duplicate checks, generation
prompts and attempts, original image identity, Grok job/stream/answer,
movement/highlight findings, score, redraw advice, classification rationale
and Hui acceptance history. Integration archives these records under
`private-inputs/illustration-integration/preview-*/evidence/`, keyed by ID.
These records and source controls stay off illustration cards and previews.
For the original three IDs, underlying reviewed source metadata is preserved.

## Reference and review procedure for later work

For a new batch or a resumed batch, use the project-local
[$add-exercise-illustrations](../.agents/skills/add-exercise-illustrations/SKILL.md)
skill. The default is thirty candidates in two waves, each with three workers
handling five exercises. Main cto owns the shared duplicate reservations,
cross-worker audit and combined demo; the skill defines ownership, call limits
and resume records. The reference and review rules below remain in force.
Example request: "Use $add-exercise-illustrations to add 30 exercise illustrations."
The workflow prepares drawings and a private demo for Hui's approval; Git shipping
and public deployment retain their separate authorization.

Every illustration worker uses an explicitly selected full-capability model and
`xhigh` reasoning effort. Resolve the latest suitable available model when a new
batch starts; the verified baseline on 2026-11-04 is `gpt-6.1-sol`. Pin the resolved
model and effort for both waves, resumes and replacements, and hold affected work
if those settings cannot be applied. The skill defines launch requirements and
private records for requested versus observed settings. Image generation and Grok
review retain their separate model settings.

1. Check the exercise blacklist first, then compare names, aliases, equipment and equivalent movements against both
   published entries and pending private records before sending a reference
   to GPT. Record the checked IDs, result and date. Reuse a duplicate's ID;
   ask Hui to decide an uncertain movement match.
2. Let Grok propose a shortlist and verify the references, then continue to
   drawing without asking Hui to approve the shortlist. Use influential fitness
   creators on YouTube; record the observed influence evidence, exact video,
   at least 1,000 observed likes, check date and observed movement timestamps.
   Existing historical references in this eleven-image integration stay intact.
3. Draw one pose and highlight all required visible target muscles. Classify
   under one broad primary group and at most one child from the taxonomy.
   Upper/middle back is one child. Other highlights do not add browsing groups.
4. Use the recorded overall-movement review policy: correct movement and
   highlights must score strictly above 80 to pass. Incorrect highlights must
   score below 78. Scores 78 through 80 fail. Minor valid pose/camera differences
   do not turn a recognizable correct exercise into a failure.
5. After an initial failure, Grok supplies specific location/change/preserve
   advice for one GPT redraw. A remaining failure requires Hui's intervention.
   Keep every attempt and review; acceptance of an image is separate from
   publication approval. Keep scores and evidence in private records.
6. Show Hui a drawing-only demo containing only the new or corrected drawings
   for the current request, without existing library cards or unrelated exercises,
   and ask for approval of that exact preview. Verify the complete production
   library privately and bind the displayed IDs and PNG hashes to its preview
   digest. This is the planned Hui approval
   checkpoint for each authorized illustration batch. Keep candidates private
   until approval, retain any failed status, and preserve the separate
   publication and deployment gates. Ask before drawing only if an unresolved
   duplicate or missing source evidence prevents the work.

## Seventeen-drawing acceptance on 2026-11-08

Hui approved the exact seventeen-drawing preview and authorized its release with
"Commit push and deploy." The preview digest is
`c82d0877b8bbc09bcf0e4a946ce95771e8128db0a6b386656db81bd903dd7c11`.
Original batch numbers remain attached to the private approval record.

Thirteen retain verified Grok passes. Parallel-bar chest dip, Seated barbell
reverse wrist curl, Forearm side plank and the corrected Standing reverse cable
fly retain their failed Grok results and separate direct-Hui acceptance. The cable
image has two separate crossing strands as requested by Hui; its prior drawings,
reference observations and reviewer disagreement remain private.

Sixteen additions retain standalone IDs and Standing EZ-bar reverse curl uses its
existing source ID. The prior seventy-eight registry entries and all historical
PNG bytes remain unchanged. The eight newly blacklisted candidates are excluded;
five back-reference slots remain incomplete and add no placeholder cards.
The source routine catalog, workout storage, Google sync and browsing taxonomy
are unchanged.

## Six-source-exercise acceptance on 2026-11-07

Hui approved the exact seventy-eight-card preview with digest
`918a34a0c9495a47a613b928cb6e58020fe88d447b04553b41ea84dba9e5f4c2`.
The six additions retain their existing source IDs: standing bent-over low-cable
rope row, standing cable EZ-bar curl, standing low-cable rope hammer curl,
Smith-machine JM press, upright seated machine biceps curl and chest-supported
EZ-bar spider curl.

The final JM press drawing uses a head-end view to make its narrow overhand grip
visible. The single-leg 45-degree leg press keeps its existing ID and display
data with the approved side-view image. All other existing display entries and
all prior PNG bytes remain unchanged. Both rare machine-curl candidates stay
outside the registry. Rejected previews, original provider results and Hui's
decisions remain private; the underlying routine catalog and source media are
unchanged.

## Twenty-five-drawing acceptance on 2026-11-05

Hui accepted all twenty-five retained drawings, including the exact goblet squat
and seated dumbbell wrist curl images after cto's independent visual review.
Twenty-three retain verified Grok passes. The other two retain their original
failed Grok reviews and separate direct-Hui acceptance; cto's assessment does
not relabel either result as a Grok pass.

The original forty-seven entries and PNG bytes remain unchanged. The rejected
curl/extension duplicate is excluded, preserving the existing Seated leg extension
and its Quadriceps display data. Four source-blocked slots remain incomplete
and add no placeholder cards. Approval binds all accepted IDs, display entries
and exact image hashes to the production-faithful seventy-two-card demo.

## Thirty-drawing acceptance on 2026-11-03

Hui's explicit "all accepted" accepts all thirty drawings in the two-wave demo,
including its three held candidates. Twenty-six reuse existing source exercise
IDs; hip thrust, cable glute kickback, hanging knee raise and forearm plank retain
the four standalone IDs allocated before drawing. The prior seventeen entries
and image bytes remain intact.

Twenty-seven drawings retain verified Grok passes. Pull-up and unilateral
plate-loaded lat pulldown retain their final rejected reviews after the one
permitted redraw. Cable glute kickback retains its unverified reviewer-runtime
result. These three have separate direct-Hui acceptance; none is relabeled as a
Grok pass, and no extra provider call is made. Acceptance records bind each ID,
display entry and exact PNG hash to the reviewed demo digest. Original source
observations, prompts, all attempts and review evidence stay private by ID.

This is local content adoption. Git shipping and public deployment retain their
separate authorization gates.

## Six-drawing acceptance on 2026-11-03

Hui's explicit "all 6 approved" accepts the exact drawings shown in the demo:
incline dumbbell curl, cable rope triceps pushdown, chest-supported plate-loaded
row, machine rear-delt fly, standing machine calf raise and standing cable
oblique twist. Five retain existing source IDs; the oblique twist retains its
allocated standalone ID. The prior eleven entries and images remain intact.

The private acceptance records bind each ID, display entry and image hash to
the reviewed demo and Hui's instruction. Four drawings retain their Grok
passes. The calf retains its rejected final Grok result, and the oblique twist
retains its failed review transport record; both have separate direct-Hui
acceptance. Neither is relabeled as a Grok pass. No additional Grok completion
is needed for this accepted batch. Routine evidence review and public
deployment retain their own gates.

The initial 2.6.0 integration below performs no discovery, drawing or provider calls.

## Prepare the existing eleven for Hui

From the integration worktree, use Node 22.13 or later:

```sh
npm run illustrations:preview -- --spike-root /absolute/path/to/existing-spike
```

This one-time importer reads the existing eleven records and current PNGs. It
verifies each accepted score, movement/highlight result, exact context/image
hash, completed Grok job and actual zero-tool/zero-skill stream. It archives
those exact files privately. It does not invoke Grok or GPT or alter originals.

The candidate builds twice with the normal Vite renderer and shared display
projection. The two client file sets must be byte-identical. Its manifest binds
production inputs, registry entries, archived evidence and built client hashes.
The complete assembly works without the old spike after preparation.

```sh
npm run illustrations:serve -- --manifest <returned-path> --digest <returned-sha256>
```

Review the returned local URL and exact digest. Any changed input, image,
entry, evidence file or renderer invalidates it. Normal builds read only the
approved registry, which remains empty before Hui approves this candidate.
Private preview storage is local to its origin and is never automatically
imported into production browser storage or an account.

## Promote after Hui's exact approval

Hui must first review the complete architecture draft and exact preview.
Only Hui may accept the architectural decision. Record the real chat reference;
then use the already prepared manifest and approved digest:

```sh
npm run illustrations:promote -- --manifest <returned-path> --digest <approved-sha256> --approval-ref <real-Hui-chat-reference>
```

This initial-integration command requires the existing empty registry and no
prior illustration asset directory. It rechecks the complete preview, copies
only staged approved assets into `content/illustration-assets/`, and records
Hui's entry-set-bound approval. It rebuilds normally and requires the delivered
client files to equal the approved preview; failure restores the original
registry and removes only assets created by that attempt.

`npm run catalog:build` validates registry and image hashes, derives
`public/data/exercise-illustrations.json` and `public/media/illustrations/`, and
removes stale generated images. Generated products stay ignored. The public
projection contains display fields only. Commit the approved registry and
content assets with the implementation after local promotion; a clean checkout
then reproduces the same client without private records or the old worktree.
Keep private evidence available for later audits.

## Verification and release

Run unit and integration coverage, content validation and the Firebase emulator
lane. The emulator requires Java 21 or later; an isolated temporary runtime is
sufficient. Its independent-client tests cover mixed IDs and account isolation.
Use Ego Browser for desktop and 390 CSS-pixel rendering, filters, enlargement,
selection, Preview, canceled/failed save, browser save/reload, source catalog
regressions and console diagnostics. Live Google OAuth and a second physical
device remain production release checks; emulator success does not prove them.

Older open clients must refresh before reading workouts containing standalone
IDs. Existing saved local/cloud snapshots keep their IDs and target values;
there is no schema rewrite or new Firestore rule. The existing unreadable-state
protection remains active. Hui authorized committing, pushing and merging this integration on 2026-11-02.
Follow the separate post-commit main-push deployment checkpoint in `AGENTS.md`.
