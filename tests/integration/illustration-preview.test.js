import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { stableJsonStringify } from '../../scripts/lib/routine-data.mjs';
import { illustrationInputs, verifyIllustrationPreview, promoteIllustrationPreview, prepareIllustrationPreview } from '../../scripts/lib/illustration-preview.mjs';
import { rendererWorkspace } from '../helpers/renderer-workspace.js';
const roots=[],sha=x=>createHash('sha256').update(x).digest('hex');
afterEach(async()=>Promise.all(roots.splice(0).map(p=>rm(p,{recursive:true,force:true}))));
async function fixture(){const root=await mkdtemp(join(tmpdir(),'gym-illustration-preview-'));roots.push(root);await mkdir(join(root,'src'));await mkdir(join(root,'content'));await mkdir(join(root,'private-inputs/integration/assets'),{recursive:true});await mkdir(join(root,'private-inputs/integration/evidence'),{recursive:true});await mkdir(join(root,'private-inputs/integration/site/client'),{recursive:true});await writeFile(join(root,'src/app.js'),'renderer');await writeFile(join(root,'content/exercise-illustrations.json'),stableJsonStringify({registryVersion:1,approval:null,entries:[]}));const body={illustrationPreviewVersion:1,state:'AWAITING_HUI_PREVIEW_APPROVAL',directory:'private-inputs/integration',inputs:await illustrationInputs(root),registry:{registryVersion:1,approval:null,entries:[]},evidence:[],builtClientFiles:[{path:'index.html',sha256:sha('preview'),size:7}]};await writeFile(join(root,'private-inputs/integration/site/client/index.html'),'preview');const m={...body,compositeDigest:sha(stableJsonStringify(body))};const path=join(root,'private-inputs/integration/manifest.json');await writeFile(path,stableJsonStringify(m));return{root,m,path};}
it('verifies the exact candidate preview and rejects renderer or displayed-file changes',async()=>{const f=await fixture();expect((await verifyIllustrationPreview({rootDir:f.root,manifestPath:f.path,digest:f.m.compositeDigest})).compositeDigest).toBe(f.m.compositeDigest);await writeFile(join(f.root,'src/app.js'),'changed');await expect(verifyIllustrationPreview({rootDir:f.root,manifestPath:f.path,digest:f.m.compositeDigest})).rejects.toThrow('ILLUSTRATION_INPUTS_CHANGED');await writeFile(join(f.root,'src/app.js'),'renderer');await writeFile(join(f.root,'private-inputs/integration/site/client/index.html'),'changed');await expect(verifyIllustrationPreview({rootDir:f.root,manifestPath:f.path,digest:f.m.compositeDigest})).rejects.toThrow('ILLUSTRATION_PREVIEW_CHANGED');});
it('requires exact direct-Hui approval before any public-content write',async()=>{const f=await fixture(),before=await readFile(join(f.root,'content/exercise-illustrations.json'));for(const approval of[null,{approvedBy:'cto',previewDigest:f.m.compositeDigest,approvalRef:'test'},{approvedBy:'Hui',previewDigest:'a'.repeat(64),approvalRef:'test'}])await expect(promoteIllustrationPreview({rootDir:f.root,manifestPath:f.path,digest:f.m.compositeDigest,approval})).rejects.toThrow('ILLUSTRATION_HUI_APPROVAL_REQUIRED');expect(await readFile(join(f.root,'content/exercise-illustrations.json'))).toEqual(before);});
it('rejects a forged digest and a manifest outside private inputs',async()=>{const f=await fixture();await expect(verifyIllustrationPreview({rootDir:f.root,manifestPath:f.path,digest:'b'.repeat(64)})).rejects.toThrow('ILLUSTRATION_PREVIEW_DIGEST_MISMATCH');const outside=join(f.root,'manifest.json');await writeFile(outside,stableJsonStringify(f.m));await expect(verifyIllustrationPreview({rootDir:f.root,manifestPath:outside,digest:f.m.compositeDigest})).rejects.toThrow('ILLUSTRATION_PREVIEW_PATH_INVALID');});

async function experimentFixture() {
  const root = await rendererWorkspace(); roots.push(root);
  // This fixture models the initial migration, independently of released content.
  await writeFile(join(root, 'content/exercise-illustrations.json'), stableJsonStringify({ registryVersion: 1, approval: null, entries: [] }));
  await rm(join(root, 'content/illustration-assets'), { recursive: true, force: true });
  const spike = await mkdtemp(join(tmpdir(), 'gym-spike-fixture-')); roots.push(spike);
  const old = join(spike, 'private-inputs/illustration-spike');
  await mkdir(join(old, 'round-3/records'), { recursive: true });
  const ids = [];
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZAAAAAElFTkSuQmCC', 'base64');
  const imageSha256 = sha(bytes);
  for (let i = 1; i <= 11; i++) {
    const id = `spike-00000000-0000-4000-8000-${String(i).padStart(12, '0')}`; ids.push(id);
    const name = `Fixture movement ${i}`;
    const context = { entry: { sourceKey: id }, evidence: { sources: [{ id: 'pose' }] } };
    const inputSha256 = sha(JSON.stringify(context));
    const answer = { policyId: 'hui-overall-movement-v2', imageSha256, inputSha256, score: 91,
      movement: { status: 'correct', evidenceIds: ['pose'] }, highlights: { status: 'correct', evidenceIds: ['pose'] } };
    const candidatePath = join(spike, `${id}.png`); await writeFile(candidatePath, bytes);
    const job = { jobId: `vision-fixture-${i}`, status: 'completed', toolBoundaryVerified: true,
      preflight: { projectInstructions: 0, hooks: 0, skills: 0, plugins: 0, mcpServers: 0 },
      images: [{ sha256: imageSha256 }], toolCalls: [], advertisedTools: [] };
    const jobDir = join(old, 'live/jobs', job.jobId); await mkdir(jobDir, { recursive: true });
    await writeFile(join(jobDir, 'job.json'), JSON.stringify(job));
    await writeFile(join(jobDir, 'answer.json'), JSON.stringify(answer));
    await writeFile(join(jobDir, 'stream.ndjson'), [
      { type: 'system', subtype: 'init', tools: [], skills: [], mcp_servers: [] },
      { type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(answer) }
    ].map(x => JSON.stringify(x)).join('\n'));
    const record = { id, name, equipment: 'Bodyweight', candidatePath, publicationAuthorized: false,
      classification: { sourceName: name, group: 'chest', subgroup: null }, brief: { muscleHighlights: ['Pectorals'] },
      run: { status: 'candidate_accepted', context, inputSha256, attempts: [{ imageSha256, inputSha256, roundTwoReview: answer }] }, reviewJobs: [job] };
    await writeFile(join(old, 'round-3/records', `${id}.json`), JSON.stringify(record));
  }
  await writeFile(join(old, 'round-3/index.json'), JSON.stringify({ ids }));
  return { root, spike };
}

it('builds twice, survives loss of the old spike, and promotes to an identical clean production build', async () => {
  const f = await experimentFixture();
  const result = await prepareIllustrationPreview({ rootDir: f.root, spikeRoot: f.spike });
  expect(result.count).toBe(11);
  const registryPath = join(f.root, 'content/exercise-illustrations.json');
  expect(JSON.parse(await readFile(registryPath)).entries).toHaveLength(0);
  await rename(f.spike, `${f.spike}-moved`); roots.push(`${f.spike}-moved`);
  const args = { rootDir: f.root, manifestPath: result.manifestPath, digest: result.compositeDigest };
  const manifest = await verifyIllustrationPreview(args);
  expect(manifest.evidence).toHaveLength(11);
  const promoted = await promoteIllustrationPreview({ ...args, approval: { approvedBy: 'Hui', previewDigest: args.digest, approvalRef: 'TEST-FIXTURE-ONLY' } });
  expect(promoted.state).toBe('PROMOTED_LOCALLY');
  expect(JSON.parse(await readFile(registryPath)).entries).toHaveLength(11);
  await expect(promoteIllustrationPreview({ ...args, approval: { approvedBy: 'Hui', previewDigest: args.digest, approvalRef: 'TEST-FIXTURE-ONLY' } })).rejects.toThrow('ILLUSTRATION_INPUTS_CHANGED');
}, 30000);

it('rejects changed archived evidence and rolls back if a normal build differs from the approved preview', async () => {
  const f = await experimentFixture();
  const result = await prepareIllustrationPreview({ rootDir: f.root, spikeRoot: f.spike });
  const path = join(f.root, result.manifestPath), m = JSON.parse(await readFile(path));
  const directory = join(f.root, m.directory), proofPath = join(directory, m.evidence[0].answer.path);
  const answer = await readFile(proofPath); await writeFile(proofPath, 'changed');
  await expect(verifyIllustrationPreview({ rootDir: f.root, manifestPath: path, digest: m.compositeDigest })).rejects.toThrow('ILLUSTRATION_REVIEW_CHANGED');
  await writeFile(proofPath, answer);
  const html = m.builtClientFiles.find(f => f.path === 'index.html');
  await writeFile(join(directory, 'site/client/index.html'), 'changed'); html.sha256 = sha('changed'); html.size = 7;
  const { compositeDigest: _old, ...body } = m; m.compositeDigest = sha(stableJsonStringify(body));
  await writeFile(path, stableJsonStringify(m));
  await expect(promoteIllustrationPreview({ rootDir: f.root, manifestPath: path, digest: m.compositeDigest,
    approval: { approvedBy: 'Hui', previewDigest: m.compositeDigest, approvalRef: 'TEST-FIXTURE-ONLY' } })).rejects.toThrow('ILLUSTRATION_PROMOTION_REBUILD_MISMATCH');
  expect(JSON.parse(await readFile(join(f.root, 'content/exercise-illustrations.json'))).entries).toHaveLength(0);
  await expect(readFile(join(f.root, 'content/illustration-assets'))).rejects.toMatchObject({ code: 'ENOENT' });
}, 30000);
