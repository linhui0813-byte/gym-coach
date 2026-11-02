import { SOURCE_EXERCISE_ID, STANDALONE_EXERCISE_ID, isExerciseId } from './exercise-id.mjs';
import { ILLUSTRATION_GROUPS } from './illustration-taxonomy.mjs';
export const exactKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',');
const text = (value, max = 160) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const normalized = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const fail = code => { throw new Error(code); };
export const illustrationImagePath = (id, hash) => `/media/illustrations/${id.replaceAll(':', '_')}/v1-${hash.slice(0, 12)}.png`;

export function validateIllustrationEntries(entries, sourceEntries = []) {
  if (!Array.isArray(entries) || entries.length > 1000) fail('ILLUSTRATION_ENTRIES_INVALID');
  const sourceById = new Map(sourceEntries.map(e => [e.id, e]));
  const sourceNames = new Set(sourceEntries.flatMap(e => [e.name, ...(e.aliases ?? [])]).map(normalized));
  const ids = new Set(), names = new Set();
  for (const e of entries) {
    if (!exactKeys(e, ['id', 'name', 'equipment', 'classification', 'muscles', 'image']) || !isExerciseId(e.id)) fail('ILLUSTRATION_ID_INVALID');
    if (!text(e.name) || !text(e.equipment, 100) || !Array.isArray(e.muscles) || !e.muscles.length || e.muscles.length > 12 || e.muscles.some(m => !text(m, 80)) || new Set(e.muscles).size !== e.muscles.length) fail('ILLUSTRATION_ENTRY_INVALID');
    if (ids.has(e.id) || names.has(normalized(e.name))) fail('ILLUSTRATION_DUPLICATE');
    ids.add(e.id); names.add(normalized(e.name));
    if (SOURCE_EXERCISE_ID.test(e.id) && sourceById.get(e.id)?.name !== e.name) fail('ILLUSTRATION_SOURCE_MISMATCH');
    if (STANDALONE_EXERCISE_ID.test(e.id) && sourceNames.has(normalized(e.name))) fail('ILLUSTRATION_DUPLICATE_SOURCE');
    const c = e.classification, group = ILLUSTRATION_GROUPS.find(g => g.id === c?.group);
    if (!exactKeys(c, ['sourceName', 'group', 'subgroup']) || c.sourceName !== e.name || !group || (c.subgroup !== null && !group.subgroups.some(s => s.id === c.subgroup))) fail('ILLUSTRATION_CLASSIFICATION_INVALID');
    if (!exactKeys(e.image, ['src', 'sha256']) || typeof e.image.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(e.image.sha256) || e.image.src !== illustrationImagePath(e.id, e.image.sha256)) fail('ILLUSTRATION_IMAGE_INVALID');
  }
  return entries;
}

export function validateIllustrationDisplay(manifest, sourceEntries = []) {
  if (!exactKeys(manifest, ['libraryVersion', 'entries']) || manifest.libraryVersion !== 1 || !Array.isArray(manifest.entries)) fail('ILLUSTRATION_DISPLAY_INVALID');
  const entries = manifest.entries.map(e => {
    if (!exactKeys(e, ['sourceKey', 'name', 'equipment', 'classification', 'muscles', 'image', 'origin']) || e.origin !== (SOURCE_EXERCISE_ID.test(e.sourceKey) ? 'source' : 'standalone')) fail('ILLUSTRATION_DISPLAY_INVALID');
    return { id: e.sourceKey, name: e.name, equipment: e.equipment, classification: e.classification, muscles: e.muscles, image: e.image };
  });
  validateIllustrationEntries(entries, sourceEntries);
  return manifest.entries;
}
