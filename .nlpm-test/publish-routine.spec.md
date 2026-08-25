---
artifact: .agents/skills/publish-routine/SKILL.md
type: skill
min_score: 100
---

## Triggers On

- "Add this YouTube workout to the published routines: https://www.youtube.com/watch?v=mzLUHqZ6YFE"
- "Onboard https://www.youtube.com/watch?v=mzLUHqZ6YFE into Gym Coach"
- "Publish this exact workout source: https://www.youtube.com/watch?v=mzLUHqZ6YFE"
- "Use $publish-routine https://www.youtube.com/watch?v=mzLUHqZ6YFE"
- "Take this one YouTube workout through the reviewed catalog workflow: https://www.youtube.com/watch?v=mzLUHqZ6YFE"

## Does Not Trigger On

- "https://www.youtube.com/watch?v=mzLUHqZ6YFE"
- "Summarize https://www.youtube.com/watch?v=mzLUHqZ6YFE"
- "Is this workout good for my back? https://www.youtube.com/watch?v=mzLUHqZ6YFE"
- "Publish https://www.youtube.com/watch?v=mzLUHqZ6YFE and https://www.youtube.com/watch?v=dQw4w9WgXcQ"
- "Search the catalog for dumbbell workouts"
- "Commit and push the current branch"
- "Deploy the newest version"

## Frontmatter Valid

Required fields:

- name: publish-routine
- description: starts with "Use when" and names adding, onboarding, and publishing one YouTube workout
- description: excludes summarization, workout advice, batches, catalog search, Git shipping, and deployment

## Output Contains

- Invocation: `$publish-routine <one exact YouTube URL>`
- Three real `<example>` blocks outside fenced code, covering explicit publication, a bare URL, and a multiple-URL request
- Decision table separating local publication, read-only requests, batches, and Git or deployment authority
- Final state: exactly one of `COMPLETE`, `PARTIAL`, or `BLOCKED`
- Final report fields: last completed stage, artifact paths, verification evidence, and next requirement
- Scope boundary: a bare URL is read-only
- Source approval boundary: explicit publication for one exact source
- Standing delegation: one exact publication request authorizes one complete local publication run without later permission questions
- Visual-observation boundary: the run includes one bounded Ego Browser observation session for the canonical video ID
- Qwen boundary: one read-only review of exactly the authorized input and imported draft, with no automatic retry or human fallback
- Media boundary: one initial capture plus at most two named recapture passes, followed by cto hash-bound approval under Hui's publication delegation
- Licensing boundary: operational authorization is not a copyright or licensing claim
- Git boundary: commit, push, pull request, merge, and deployment need separate authority
