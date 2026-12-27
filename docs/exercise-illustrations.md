# Android exercise illustrations

For reuse terms and a credit example, see [Illustration licensing](../content/ILLUSTRATIONS.md).
Before adding a new drawing to that notice, check rights in the output and any
third-party material. Visual approval alone does not establish those rights.

## What belongs in a build

The [registry](../content/exercise-illustrations.json) binds the approved entry set
to a review digest. A [mandatory exclusion list](../content/exercise-blacklist.json)
filters by permanent ID, normalized name and aliases. The starter registry retains
101 entries, including three excluded ones. Preserve their historical bytes;
never include their images in the deliverable. Only approved display fields are
exported. Do not change an original exercise to match a later display correction.

`data/routines/` and `content/sources.json` are reviewed identity and alias inputs,
not user workouts. Source IDs use `routine:block:exercise`; standalone IDs use a
permanent `spike-` UUID. Never derive an ID from a translated title or list rank.
Keep the source name and one group, optionally one matching child, from the
[taxonomy](../src/illustration-taxonomy.mjs). Highlighted muscles are separate
from the browsing group. English A–Z order affects browsing, not saved routines.

## Adding or correcting a drawing

1. Check exclusions, aliases, movement, equipment and variants against the latest
   verified catalog, reviewed sources, archived and pending entries before
   research. Reserve one identity. Stop on uncertain equivalence.
2. Verify the actual movement and equipment in a qualifying demonstration.
   Preserve the reference, observed timestamps, reach and date privately. Use
   one clear pose, a gray anatomical figure, red target muscles and a plain
   background. Keep the image text-free and exercise names in English.
3. Privately verify the complete candidate library and the specific preview.
   Bind the display fields, immutable ID and exact PNG, evidence and preview
   digests. A review must examine the actual PNG, not a filename. An independent
   reviewer checks movement, equipment, anatomy and highlights. Only a score
   above 80 with correct movement and highlights and no unresolved issues passes.
   Missing evidence or visibility blocks review; never substitute an automatic pass.
4. In the managed workflow, follow the drawing-specific instructions on
   `factory_board`. Ron reviews before Hui approves the exact drawing. A failed
   drawing gets at most one redraw and independent recheck before a hold. Changed
   art or display data invalidates approval. Keep inputs, evidence, prompts,
   scores, decisions and signing material outside Git and public outputs.
5. Confirm the private approval again before integration, review and publication.
   Artwork approval is not permission to upload, merge or release. For approved
   standalone additions use [cumulative catalog batches](../android/catalog-batches.md)
   against the latest signed predecessor, never a new export of the seed.
   Keep all referenced Git commits available. Verify new public PNG hashes,
   sign the whole catalog once, and verify the published bytes and revision.
   Catalog-only releases do not require a new APK, phone or emulator.

Run `npm test && npm run build` from the root. These checks validate data,
not rights to distribute it, visual fidelity or permission to publish.
