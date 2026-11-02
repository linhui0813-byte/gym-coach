import { createHash } from 'node:crypto';
import { readFile, mkdir, lstat, realpath, rm, rename, mkdtemp, writeFile } from 'node:fs/promises';
import { join, dirname, sep, resolve } from 'node:path';
import { validateIllustrationEntries, exactKeys } from '../../src/illustration-data.mjs';
import { SOURCE_EXERCISE_ID } from '../../src/exercise-id.mjs';
import { stableJsonStringify } from './routine-data.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = code => { throw new Error(code); };
export const illustrationEntrySetHash = entries => hash(stableJsonStringify(entries));
export const routineExerciseEntries = routines => routines.flatMap(r => r.blocks.flatMap(b => b.exercises.map(e => ({ id: `${r.id}:${b.order}:${e.order}`, name: e.name, aliases: e.aliases ?? [] }))));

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
  return { libraryVersion: 1, entries: registry.entries.map(e => ({ sourceKey: e.id, name: e.name, equipment: e.equipment, classification: e.classification, muscles: e.muscles, image: e.image, origin: SOURCE_EXERCISE_ID.test(e.id) ? 'source' : 'standalone' })) };
}
export async function readIllustrationRegistry(rootDir) {
  try { return JSON.parse(await readFile(join(rootDir, 'content/exercise-illustrations.json'), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { registryVersion: 1, approval: null, entries: [] }; throw e; }
}
export async function prepareIllustrationCatalog({ rootDir, routines, registry = null, assetRoot = null, allowUnapproved = false }) {
  registry ??= await readIllustrationRegistry(rootDir);
  const manifest = illustrationDisplayManifest(registry, { sourceEntries: routineExerciseEntries(routines), allowUnapproved });
  const expectedRoot = resolve(await realpath(rootDir), assetRoot ?? 'content/illustration-assets');
  const root = await realpath(expectedRoot).catch(e => { if (!registry.entries.length && e.code === 'ENOENT') return null; throw e; });
  if (root && root !== expectedRoot) fail('ILLUSTRATION_ASSET_PATH_INVALID');
  const assets = [];
  for (const e of registry.entries) {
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
async function safeOutputDirectory(rootDir, relativePath) {
  const root = await realpath(rootDir);
  let current = root;
  for (const part of relativePath.split('/')) {
    current = join(current, part);
    try { if (!(await lstat(current)).isDirectory() || (await lstat(current)).isSymbolicLink()) fail('ILLUSTRATION_OUTPUT_PATH_INVALID'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; await mkdir(current); }
  }
  return current;
}
export async function writeIllustrationCatalog(rootDir, prepared) {
  // Check every output parent before replacing either generated product.
  const media = await safeOutputDirectory(rootDir, 'public/media');
  const data = await safeOutputDirectory(rootDir, 'public/data');
  const target = join(media, 'illustrations'), out = join(data, 'exercise-illustrations.json');
  for (const path of [target, out]) {
    try { if ((await lstat(path)).isSymbolicLink()) fail('ILLUSTRATION_OUTPUT_PATH_INVALID'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  const stage = await mkdtemp(join(media, '.illustrations-'));
  try {
    for (const a of prepared.assets) { const dest = join(stage, a.tail); await mkdir(dirname(dest), { recursive: true }); await writeFile(dest, a.bytes); }
    await rm(target, { recursive: true, force: true }); await rename(stage, target);
    const bytes = stableJsonStringify(prepared.manifest); await writeFile(out, bytes);
    return { count: prepared.manifest.entries.length, sha256: hash(bytes) };
  } finally { await rm(stage, { recursive: true, force: true }); }
}
