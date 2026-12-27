import{expect,it}from'vitest';
import{validateIllustrationRegistry,illustrationEntrySetHash,illustrationDisplayManifest}from'../../scripts/lib/illustration-catalog.mjs';
const id='spike-00000000-0000-4000-8000-000000000001';
const sourceEntries=[{id:'source:1:1',name:'Lat pulldown',aliases:['Wide-grip pulldown']}];
const entry=()=>({id,name:'Push-up',equipment:'Bodyweight',classification:{sourceName:'Push-up',group:'chest',subgroup:null},muscles:['Pectorals','Triceps'],image:{src:`/media/illustrations/${id}/v1-${'a'.repeat(12)}.png`,sha256:'a'.repeat(64)}});
const candidate=()=>({registryVersion:1,approval:null,entries:[entry()]});
function approved(){const r=candidate();r.approval={mode:'direct_hui',approvedBy:'Hui',approvedAt:'2026-11-02T12:00:00Z',previewDigest:'b'.repeat(64),entrySetSha256:illustrationEntrySetHash(r.entries)};return r;}
it('accepts an empty approved catalog without private data',()=>expect(validateIllustrationRegistry({registryVersion:1,approval:null,entries:[]},{sourceEntries}).entries).toEqual([]));
it('blocks candidate data in normal builds and permits it only for explicit preview preparation',()=>{const r=candidate();expect(()=>validateIllustrationRegistry(r,{sourceEntries})).toThrow('ILLUSTRATION_APPROVAL_REQUIRED');expect(validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true}).entries).toHaveLength(1);});
it('accepts a direct Hui approval bound to the exact entry set',()=>{const r=approved();expect(validateIllustrationRegistry(r,{sourceEntries}).entries[0].id).toBe(id);r.entries[0].muscles=['Pectorals'];expect(()=>validateIllustrationRegistry(r,{sourceEntries})).toThrow('ILLUSTRATION_APPROVAL_CHANGED');});
it('rejects wrong-parent, multi-group and stale source classifications',()=>{for(const c of[{sourceName:'Push-up',group:'chest',subgroup:'triceps'},{sourceName:'Push-up',group:['chest','arms'],subgroup:null},{sourceName:'Different',group:'chest',subgroup:null}]){const r=candidate();r.entries[0].classification=c;expect(()=>validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true})).toThrow('ILLUSTRATION_CLASSIFICATION_INVALID');}});
it('preserves source-tuple identities and rejects missing or renamed source bindings',()=>{const r=candidate();Object.assign(r.entries[0],{id:'source:1:1',name:'Lat pulldown',classification:{sourceName:'Lat pulldown',group:'back',subgroup:'lats'},image:{src:`/media/illustrations/source_1_1/v1-${'a'.repeat(12)}.png`,sha256:'a'.repeat(64)}});expect(validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true}).entries[0].id).toBe('source:1:1');r.entries[0].name='Renamed';r.entries[0].classification.sourceName='Renamed';expect(()=>validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true})).toThrow('ILLUSTRATION_SOURCE_MISMATCH');});
it('rejects duplicate identities, existing aliases and malformed standalone IDs',()=>{let r=candidate();r.entries.push(structuredClone(r.entries[0]));expect(()=>validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true})).toThrow('ILLUSTRATION_DUPLICATE');r=candidate();r.entries[0].name='Wide-grip pulldown';r.entries[0].classification.sourceName=r.entries[0].name;expect(()=>validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true})).toThrow('ILLUSTRATION_DUPLICATE_SOURCE');r=candidate();r.entries[0].id='spike-not-a-uuid';expect(()=>validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true})).toThrow('ILLUSTRATION_ID_INVALID');});
it('rejects remote, traversal and hash-mismatched media identities',()=>{for(const src of['https://example.test/image.png','/media/illustrations/../private.png',`/media/illustrations/${id}/v1-${'c'.repeat(12)}.png`]){const r=candidate();r.entries[0].image.src=src;expect(()=>validateIllustrationRegistry(r,{sourceEntries,allowUnapproved:true})).toThrow('ILLUSTRATION_IMAGE_INVALID');}});
it('projects only approved display fields, excluding approval and review metadata',()=>{const r=approved();const m=illustrationDisplayManifest(r,{sourceEntries});expect(m.entries[0]).toMatchObject({sourceKey:id,name:'Push-up',origin:'standalone'});expect(m.libraryVersion).toBe(1);expect(JSON.stringify(m)).not.toMatch(/approvedBy|previewDigest|score|references|private-inputs/);});

it('validates the public projection and rejects wrong origins or private fields', async () => {
  const { validateIllustrationDisplay } = await import('../../src/illustration-data.mjs');
  const display = illustrationDisplayManifest(approved());
  expect(validateIllustrationDisplay(display)).toEqual(display.entries);
  for (const patch of [{ origin: 'source' }, { review: 'not public' }]) {
    const entries = [{ ...display.entries[0], ...patch }];
    expect(() => validateIllustrationDisplay({ ...display, entries })).toThrow('ILLUSTRATION_DISPLAY_INVALID');
  }
  expect(() => validateIllustrationDisplay({ ...display, libraryVersion: 2 })).toThrow('ILLUSTRATION_DISPLAY_INVALID');
});
