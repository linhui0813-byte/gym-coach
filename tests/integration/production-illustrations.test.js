import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { prepareIllustrationCatalog, writeIllustrationCatalog, illustrationEntrySetHash } from '../../scripts/lib/illustration-catalog.mjs';
import { copyStaticPublic } from '../../scripts/lib/isolated-site-build.mjs';
import { validateRepository } from '../../scripts/lib/content-pipeline.mjs';
import { rendererWorkspace } from '../helpers/renderer-workspace.js';
const roots=[];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZAAAAAElFTkSuQmCC','base64');
const sha=createHash('sha256').update(png).digest('hex'),id='spike-00000000-0000-4000-8000-000000000001';
async function fixture(){const root=await mkdtemp(join(tmpdir(),'gym-illustrations-test-'));roots.push(root);const entry={id,name:'Push-up',equipment:'Bodyweight',classification:{sourceName:'Push-up',group:'chest',subgroup:null},muscles:['Pectorals','Triceps'],image:{src:`/media/illustrations/${id}/v1-${sha.slice(0,12)}.png`,sha256:sha}};const registry={registryVersion:1,approval:null,entries:[entry]};registry.approval={mode:'direct_hui',approvedBy:'Hui',approvedAt:'2026-11-02T00:00:00Z',previewDigest:'a'.repeat(64),entrySetSha256:illustrationEntrySetHash(registry.entries)};const assetRoot=join(root,'content/illustration-assets');const path=join(assetRoot,entry.image.src.slice('/media/illustrations/'.length));await mkdir(join(assetRoot,id),{recursive:true});await writeFile(path,png);return{root,registry,path,assetRoot};}
afterEach(async()=>{await Promise.all(roots.splice(0).map(root=>rm(root,{recursive:true,force:true})));});
it('validates illustration publication authority during content validation as well as build', async () => {
  const f = await fixture(), root = await rendererWorkspace(); roots.push(root);
  f.registry.approval = null;
  await writeFile(join(root, 'content/exercise-illustrations.json'), JSON.stringify(f.registry));
  await expect(validateRepository({ rootDir: root }).then(() => 'unexpectedly accepted unapproved illustrations')).rejects.toThrow('ILLUSTRATION_APPROVAL_REQUIRED');
});
it('generates only registered hash-matching PNGs and removes stale generated images',async()=>{const f=await fixture();await mkdir(join(f.root,'public/media/illustrations/stale'),{recursive:true});await writeFile(join(f.root,'public/media/illustrations/stale/image.png'),'stale');const prepared=await prepareIllustrationCatalog({rootDir:f.root,routines:[],registry:f.registry});await writeIllustrationCatalog(f.root,prepared);expect(await readdir(join(f.root,'public/media/illustrations'))).toEqual([id]);expect(await readFile(join(f.root,'public',f.registry.entries[0].image.src))).toEqual(png);expect(JSON.parse(await readFile(join(f.root,'public/data/exercise-illustrations.json'),'utf8')).entries[0].sourceKey).toBe(id);});
it('rejects modified bytes before writing public output',async()=>{const f=await fixture();await writeFile(f.path,'changed');await expect(prepareIllustrationCatalog({rootDir:f.root,routines:[],registry:f.registry})).rejects.toThrow('ILLUSTRATION_IMAGE_HASH_MISMATCH');await expect(readFile(join(f.root,'public/data/exercise-illustrations.json'))).rejects.toMatchObject({code:'ENOENT'});});
it('rejects source asset-directory symlinks',async()=>{const f=await fixture();await rm(f.assetRoot,{recursive:true});const outside=await mkdtemp(join(tmpdir(),'gym-illustrations-outside-'));roots.push(outside);await mkdir(join(outside,id));await writeFile(join(outside,id,f.path.split('/').at(-1)),png);await symlink(outside,f.assetRoot);await expect(prepareIllustrationCatalog({rootDir:f.root,routines:[],registry:f.registry})).rejects.toThrow('ILLUSTRATION_ASSET_PATH_INVALID');});
it('rejects output directory symlinks without modifying their target',async()=>{const f=await fixture(),prepared=await prepareIllustrationCatalog({rootDir:f.root,routines:[],registry:f.registry});const outside=await mkdtemp(join(tmpdir(),'gym-illustrations-output-'));roots.push(outside);await mkdir(join(f.root,'public'));await symlink(outside,join(f.root,'public/media'));await expect(writeIllustrationCatalog(f.root,prepared)).rejects.toThrow('ILLUSTRATION_OUTPUT_PATH_INVALID');expect(await readdir(outside)).toEqual([]);});
it('excludes stale illustration projections and media when assembling a clean build',async()=>{const f=await fixture();await mkdir(join(f.root,'public/data'),{recursive:true});await mkdir(join(f.root,'public/media/illustrations'),{recursive:true});await writeFile(join(f.root,'public/data/exercise-illustrations.json'),'private candidate');await writeFile(join(f.root,'public/media/illustrations/orphan.png'),'private image');await writeFile(join(f.root,'public/robots.txt'),'allow');const out=join(f.root,'copy');await copyStaticPublic(join(f.root,'public'),out);expect(await readFile(join(out,'robots.txt'),'utf8')).toBe('allow');await expect(readFile(join(out,'data/exercise-illustrations.json'))).rejects.toMatchObject({code:'ENOENT'});await expect(readFile(join(out,'media/illustrations/orphan.png'))).rejects.toMatchObject({code:'ENOENT'});});
it('removes blacklisted display entries and stale public PNGs while preserving the approval and archived image', async () => {
  const f = await fixture(), before = structuredClone(f.registry);
  await mkdir(join(f.root, 'content'), { recursive: true });
  const blacklist = { blacklistVersion: 1, entries: [{ id, name: 'Push-up', aliases: [], excludedBy: 'Hui', excludedAt: '2026-11-07', reason: 'Requested removal.' }] };
  await writeFile(join(f.root, 'content/exercise-blacklist.json'), JSON.stringify(blacklist));
  const initial = await prepareIllustrationCatalog({ rootDir: f.root, routines: [], registry: f.registry, blacklist: { blacklistVersion: 1, entries: [] } });
  await writeIllustrationCatalog(f.root, initial);
  const filtered = await prepareIllustrationCatalog({ rootDir: f.root, routines: [], registry: f.registry });
  await writeIllustrationCatalog(f.root, filtered);
  expect(filtered.manifest.entries).toEqual([]);
  expect(filtered.assets).toEqual([]);
  expect(JSON.parse(await readFile(join(f.root, 'public/data/exercise-illustrations.json'), 'utf8')).entries).toEqual([]);
  await expect(readFile(join(f.root, 'public', f.registry.entries[0].image.src))).rejects.toMatchObject({ code: 'ENOENT' });
  expect(await readFile(f.path)).toEqual(png);
  expect(f.registry).toEqual(before);
  await writeFile(join(f.root, 'content/exercise-blacklist.json'), '{invalid');
  await expect(prepareIllustrationCatalog({ rootDir: f.root, routines: [], registry: f.registry })).rejects.toThrow();
});
it('removes exactly the three Hui-blacklisted exercises from the current production library', async () => {
  const rootDir = process.cwd(), blockedIds = ['spike-290ac902-a167-4425-bf68-da599a249a98', 'spike-363da65b-5909-4306-9699-90e76be18b76', 'spike-110a6614-2fb1-452d-8f35-0fa9213f4ef9'];
  const registry = JSON.parse(await readFile(join(rootDir, 'content/exercise-illustrations.json'), 'utf8'));
  const before = structuredClone(registry), routines = JSON.parse(await readFile(join(rootDir, 'public/data/catalog.json'), 'utf8')).routines;
  const prepared = await prepareIllustrationCatalog({ rootDir, routines, registry });
  expect(registry.entries).toHaveLength(101);
  expect(prepared.manifest.entries).toHaveLength(98);
  expect(prepared.manifest.entries.map(e => e.sourceKey)).toEqual(registry.entries.filter(e => !blockedIds.includes(e.id)).map(e => e.id));
  expect(prepared.assets).toHaveLength(98);
  expect(prepared.assets.some(a => blockedIds.some(id => a.tail.includes(id)))).toBe(false);
  expect(registry).toEqual(before);
  const blacklist = JSON.parse(await readFile(join(rootDir, 'content/exercise-blacklist.json'), 'utf8'));
  for (const [index, name] of ['Standing cable pull-through', 'Bodyweight squat', 'Floor dumbbell chest fly'].entries()) {
    expect(blacklist.entries).toContainEqual(expect.objectContaining({ id: blockedIds[index], name, excludedBy: 'Hui' }));
  }
});
