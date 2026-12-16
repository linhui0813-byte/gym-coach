# Exercise blacklist

## WI-blacklist: Exclude Hui's unwanted illustration

Acceptance: Standing cable pull-through (spike-290ac902-a167-4425-bf68-da599a249a98) is absent from generated Exercises library display and media; other 77 entries and image bytes are unchanged. Preserve the approved registry, its approval hash and the historical source asset. Maintain a versioned content/exercise-blacklist.json with Hui, date, reason, ID, name and aliases. Normal and isolated preview builds use the same deny-only filter after existing approval validation. Invalid blacklist files fail closed. Future batch instructions check exclusions before provider work. Existing saved workouts are not rewritten. Add a Cloudflare redirect for the removed image URL. Prepare version 2.7.1 and local desktop/mobile QA; public deployment remains a separate checkpoint.

This is an editorial exclusion within the existing approved illustration source: it adds no positive publication authority, public field, dependency, backend, or new source routine. The original approval and image hashes remain unchanged.

## Matrix and challenge

Law (S5): output is an ordered subset of the approved registry; exclusion never changes the source, unaffected entries or approval requirements. Adding exclusions never adds output.

| Case | Lane | Spec | Assertion |
| --- | --- | --- | --- |
| Match ID even with changed display name | unit | S2 | Excluded output entry absent |
| Match normalized name or alias under another ID | unit | S2 | Exact known movement spellings excluded |
| Unrelated exercise and empty blacklist | unit | S5 | Stable order and identical display data |
| Generated exclusion subsets and repeat projection | unit | S5 | Ordered subset; unchanged registry |
| Invalid policy shape, date, owner, IDs or aliases | unit | S3 | Fail closed before display |
| Fully excluded unapproved registry | unit | S3 | Existing approval failure still required |
| Real media projection and stale output removal | integration | S5 | Missing blocked manifest entry and PNG; unchanged registered input |
| Current repository content | integration | S5 | Exactly 77 public entries and assets, blacklist present, original 78-entry approval valid |

Use actual catalog functions, filesystem and PNG bytes without mocks. Level 1-3 output/filesystem assertions. Challenge: filtering only the JSON would leave the image published; matching only the ID would permit renamed IDs; modifying the approved source would break historical hashes; bypassing validation for an empty result would permit unapproved content. Cover each explicitly before implementation.
