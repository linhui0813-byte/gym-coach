import { createHash } from 'node:crypto';
import { readFile, lstat, realpath } from 'node:fs/promises';
import { join, sep, resolve } from 'node:path';
import { validateIllustrationEntries, exactKeys } from '../../src/illustration-data.mjs';
import { SOURCE_EXERCISE_ID, isExerciseId } from '../../src/exercise-id.mjs';
import { stableJsonStringify } from './routine-data.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = code => { throw new Error(code); };
export const illustrationEntrySetHash = entries => hash(stableJsonStringify(entries));
export const routineExerciseEntries = routines => routines.flatMap(r => r.blocks.flatMap(b => b.exercises.map(e => ({ id: `${r.id}:${b.order}:${e.order}`, name: e.name, aliases: e.aliases ?? [] }))));
const emptyBlacklist = () => ({ blacklistVersion: 1, entries: [] });
const movementName = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function visibleIllustrations(entries, blacklist) {
  const invalid = () => fail('EXERCISE_BLACKLIST_INVALID');
  const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  if (!exactKeys(blacklist, ['blacklistVersion', 'entries']) || blacklist.blacklistVersion !== 1 || !Array.isArray(blacklist.entries) || blacklist.entries.length > 1000) invalid();
  const ids = new Set(), names = new Set();
  for (const e of blacklist.entries) {
    if (!exactKeys(e, ['id', 'name', 'aliases', 'excludedBy', 'excludedAt', 'reason']) || !isExerciseId(e.id) || ids.has(e.id) || !text(e.name, 160) || !text(e.reason, 1000) || e.excludedBy !== 'Hui' || !Array.isArray(e.aliases) || e.aliases.length > 32 || e.aliases.some(name => !text(name, 160))) invalid();
    if (typeof e.excludedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.excludedAt) || !Number.isFinite(Date.parse(e.excludedAt)) || new Date(e.excludedAt).toISOString().slice(0, 10) !== e.excludedAt) invalid();
    ids.add(e.id);
    for (const name of [e.name, ...e.aliases]) {
      const normalized = movementName(name);
      if (!normalized) invalid();
      names.add(normalized);
    }
  }
  return entries.filter(e => !ids.has(e.id) && !names.has(movementName(e.name)));
}

export function validateIllustrationRegistry(registry, { sourceEntries = [], allowUnapproved = false } = {}) {
  if (!exactKeys(registry, ['registryVersion', 'approval', 'entries']) || registry.registryVersion !== 1) fail('ILLUSTRATION_REGISTRY_INVALID');
  validateIllustrationEntries(registry.entries, sourceEntries);
  if (!registry.entries.length && registry.approval === null) return registry;
  if (registry.approval === null) {
    if (!allowUnapproved) fail('ILLUSTRATION_APPROVAL_REQUIRED');
    return registry;
  }
  const a = registry.approval;
  if (!exactKeys(a, ['mode', 'approvedBy', 'approvedAt', 'previewDigest', 'entrySetSha256']) || a.mode !== 'direct_hui' || a.approvedBy !== 'Hui' || !Number.isFinite(Date.parse(a.approvedAt)) || !/^[a-f0-9]{64}$/.test(a.previewDigest) || !/^[a-f0-9]{64}$/.test(a.entrySetSha256)) fail('ILLUSTRATION_APPROVAL_REQUIRED');
  if (a.entrySetSha256 !== illustrationEntrySetHash(registry.entries)) fail('ILLUSTRATION_APPROVAL_CHANGED');
  return registry;
}
export function illustrationDisplayManifest(registry, options = {}) {
  validateIllustrationRegistry(registry, options);
  const entries = visibleIllustrations(registry.entries, options.blacklist === undefined ? emptyBlacklist() : options.blacklist);
  return { libraryVersion: 1, entries: entries.map(e => ({ sourceKey: e.id, name: e.name, equipment: e.equipment, classification: e.classification, muscles: e.muscles, image: e.image, origin: SOURCE_EXERCISE_ID.test(e.id) ? 'source' : 'standalone' })) };
}
export async function prepareIllustrationCatalog({ rootDir, routines, registry, blacklist }) {
  if (!blacklist) fail('EXERCISE_BLACKLIST_INVALID');
  const manifest = illustrationDisplayManifest(registry, { sourceEntries: routineExerciseEntries(routines), blacklist });
  const visibleIds = new Set(manifest.entries.map(e => e.sourceKey));
  const expectedRoot = resolve(await realpath(rootDir), 'content/illustration-assets');
  const root = await realpath(expectedRoot).catch(e => { if (!manifest.entries.length && e.code === 'ENOENT') return null; throw e; });
  if (root && root !== expectedRoot) fail('ILLUSTRATION_ASSET_PATH_INVALID');
  const assets = [];
  for (const e of registry.entries) {
    if (!visibleIds.has(e.id)) continue;
    const tail = e.image.src.slice('/media/illustrations/'.length), path = join(root, tail);
    const actual = await realpath(path);
    if (!actual.startsWith(root + sep) || actual !== path || (await lstat(path)).isSymbolicLink()) fail('ILLUSTRATION_ASSET_PATH_INVALID');
    const bytes = await readFile(actual);
    if (hash(bytes) !== e.image.sha256) fail('ILLUSTRATION_IMAGE_HASH_MISMATCH');
    if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') fail('ILLUSTRATION_IMAGE_NOT_PNG');
    assets.push({ tail, bytes });
  }
  return { manifest, assets, registry };
}
