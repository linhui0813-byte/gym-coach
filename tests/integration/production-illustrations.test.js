import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { prepareIllustrationCatalog, illustrationEntrySetHash } from '../../scripts/lib/illustration-catalog.mjs';
import { validateRepository } from '../../scripts/lib/content-pipeline.mjs';

const roots = [];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZAAAAAElFTkSuQmCC', 'base64');
const id = 'spike-00000000-0000-4000-8000-000000000001';
const hash = data => createHash('sha256').update(data).digest('hex');
async function fixture(data = png) {
  const rootDir = await mkdtemp(join(tmpdir(), 'gym-illustrations-'));
  roots.push(rootDir);
  const entry = {
    id, name: 'Push-up', equipment: 'Bodyweight', muscles: ['Pectorals', 'Triceps'],
    classification: { sourceName: 'Push-up', group: 'chest', subgroup: null },
    image: { src: `/media/illustrations/${id}/v1-${hash(data).slice(0,12)}.png`, sha256: hash(data) }
  };
  const registry = { registryVersion: 1, entries: [entry], approval: {
    mode: 'direct_hui', approvedBy: 'Hui', approvedAt: '2026-11-02T00:00:00Z',
    previewDigest: 'a'.repeat(64), entrySetSha256: illustrationEntrySetHash([entry])
  } };
  const assetRoot = join(rootDir, 'content/illustration-assets');
  const path = join(assetRoot, entry.image.src.slice('/media/illustrations/'.length));
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
  const input = { rootDir, routines: [], registry, blacklist: { blacklistVersion: 1, entries: [] } };
  return { path, assetRoot, input, prepare: () => prepareIllustrationCatalog(input) };
}
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });

it('does not accept unapproved illustrations or an absent exclusion list', async () => {
  const { input, prepare } = await fixture();
  await expect(prepareIllustrationCatalog({ ...input, blacklist: undefined })).rejects.toThrow('EXERCISE_BLACKLIST_INVALID');
  input.registry.approval = null;
  await expect(prepare()).rejects.toThrow('ILLUSTRATION_APPROVAL_REQUIRED');
});

it('checks the hash and PNG header separately', async () => {
  const { path, prepare } = await fixture();
  await writeFile(path, 'changed');
  await expect(prepare()).rejects.toThrow('ILLUSTRATION_IMAGE_HASH_MISMATCH');
  await expect((await fixture(Buffer.alloc(32))).prepare()).rejects.toThrow('ILLUSTRATION_IMAGE_NOT_PNG');
});

it('refuses a symlink in place of the asset directory or a PNG', async () => {
  for (const which of ['assetRoot', 'path']) {
    const local = await fixture(), outside = await fixture();
    await rm(local[which], { recursive: true });
    await symlink(outside[which], local[which]);
    await expect(local.prepare()).rejects.toThrow('ILLUSTRATION_ASSET_PATH_INVALID');
    expect(await readFile(outside.path)).toEqual(png);
  }
});

it('removes blacklisted entries from the projection without editing the original', async () => {
  const { input, path, prepare } = await fixture();
  const before = structuredClone(input.registry);
  expect((await prepare()).assets[0].bytes).toEqual(png);
  input.blacklist.entries.push({ id, name: 'Push-up', aliases: [], excludedBy: 'Hui',
    excludedAt: '2026-11-07', reason: 'Requested removal.' });
  const filtered = await prepare();
  expect(filtered.manifest.entries).toEqual([]);
  expect(filtered.assets).toEqual([]);
  expect(await readFile(path)).toEqual(png);
  expect(input.registry).toEqual(before);
});

it('keeps all 101 registry entries and omits exactly the three excluded from the APK seed', async () => {
  const blocked = ['spike-290ac902-a167-4425-bf68-da599a249a98', 'spike-363da65b-5909-4306-9699-90e76be18b76', 'spike-110a6614-2fb1-452d-8f35-0fa9213f4ef9'];
  const { illustrations: { registry, manifest, assets }, blacklist } = await validateRepository();
  expect(registry.entries).toHaveLength(101);
  expect(manifest.entries).toHaveLength(98);
  expect(manifest.entries.map(e => e.sourceKey)).toEqual(registry.entries.filter(e => !blocked.includes(e.id)).map(e => e.id));
  expect(assets).toHaveLength(98);
  expect(assets.some(a => blocked.some(id => a.tail.includes(id)))).toBe(false);
  for (const [index, name] of ['Standing cable pull-through', 'Bodyweight squat', 'Floor dumbbell chest fly'].entries()) {
    expect(blacklist.entries).toContainEqual(expect.objectContaining({ id: blocked[index], name, excludedBy: 'Hui' }));
  }
}, 30000);
