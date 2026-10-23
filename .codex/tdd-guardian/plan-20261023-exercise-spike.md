# TDD Plan: Exercise library and personal workout spike

## Work Items

### WI-1: Derive a classified exercise library
- **Description**: Flatten published catalog exercises without changing reviewed source records. Bind separately curated broad group/equipment metadata to exact source identities and names.
- **Acceptance criteria**:
  - [x] Each source demonstration remains distinct and retains approved media, cues, source authority, and source prescriptions.
  - [x] All current entries are audited; uncertain classifications/equipment remain explicit.
  - [x] Search, OR selection across muscle groups, and equipment filters work together. Stale or absent metadata renders unclassified.
- **Required tests**:
  - Distinct identities, metadata binding, unknown fallback, no mutation, and source fidelity — unit, assertion level 1.
  - Broad-group and equipment/search combinations — unit, assertion level 1.

### WI-2: Store and transfer personal workouts
- **Description**: Implement pure plan editing and strict browser-storage/export/import boundaries with source references and separately authored personal targets.
- **Acceptance criteria**:
  - [x] Add, remove, reorder, rename, save, reopen, and delete named workouts.
  - [x] Personal targets start blank; source prescriptions are never overwritten.
  - [x] Local storage failures are visible; invalid imports never replace current data; unavailable exercise references are identified.
  - [x] Checklist progress survives reload and can be reset. Valid exports import into an empty browser.
- **Required tests**:
  - Plan transitions, constraints, persistence round trips, invalid imports, unavailable refs, storage failures — unit, assertion levels 1 and 2.

### WI-3: Integrate the phone-friendly workspace
- **Description**: Add Exercises and My Workouts navigation alongside the existing video notes, source-linked cards, editable session builder, and checklist mode.
- **Acceptance criteria**:
  - [x] Original routine catalog/detail routes still work. The spike opens at #exercises or #workouts.
  - [x] User actions affect visible order, saved content, progress, and import/export output.
  - [x] Labels, keyboard controls, missing-data states, and storage messages work without HTML injection.
  - [x] Production build and content validation pass; unit/integration gates pass; Ego Browser verifies desktop and 390px catalog, detail, planner, persistence, and console state.
- **Required tests**:
  - Real DOM interactions and persistence — unit/jsdom, assertion levels 1 and 2.
  - Existing build/content regression gates — integration, assertion level 3.
  - Desktop/390px visual and interaction QA — Ego Browser.

## Risks & Assumptions
- Current branch starts from main with four existing local commits; do not rewrite or ship them.
- Classification is editorial and separate from source evidence. Do not invent missing equipment or cues.
- There are already three proposed ADRs. The concrete proposed decision is staged in /tmp pending permission to exceed the proposal queue limit; existing decisions remain unchanged.
- This is a local branch-only experiment; architecture adoption, Git shipping, and deployment remain later decisions.

## Deferred / Out of Scope
- Automatic movement grouping, secondary-muscle taxonomy, favorites, weight history, accounts/sync, automatic programming, new exercise content, media capture, source review, Git shipping, deployment.
