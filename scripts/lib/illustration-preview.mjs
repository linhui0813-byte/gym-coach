import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, lstat, rm, writeFile, rename } from 'node:fs/promises';
import { join, resolve, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { stableJsonStringify } from './routine-data.mjs';
import { buildIsolatedSite } from './isolated-site-build.mjs';
import { illustrationEntrySetHash, routineExerciseEntries } from './illustration-catalog.mjs';
import { validateIllustrationRegistry } from './illustration-catalog.mjs';
import { verifyReviewedIllustration } from './illustration-review-proof.mjs';
import { illustrationImagePath } from '../../src/illustration-data.mjs';
const hash = x => createHash('sha256').update(x).digest('hex');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const fail = code => { throw new Error(code); };
const same = (a, b) => stableJsonStringify(a) === stableJsonStringify(b);

export async function illustrationFiles(root, prefix = '') {
  const files = [];
  for (const e of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isSymbolicLink()) fail('ILLUSTRATION_SYMLINK_REJECTED');
    if (e.isDirectory()) files.push(...await illustrationFiles(root, path));
    else if (e.isFile()) { const bytes = await readFile(join(root, path)); files.push({ path, sha256: hash(bytes), size: bytes.length }); }
  }
  return files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
export async function illustrationInputs(rootDir) {
  const files = [];
  for (const path of ['index.html', 'package.json', 'package-lock.json', 'vite.config.mjs', 'src', 'scripts', 'content', 'data/routines', 'public', '.openai/hosting.json']) {
    const absolute = join(rootDir, path);
    let info; try { info = await lstat(absolute); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    if (info.isSymbolicLink()) fail('ILLUSTRATION_SYMLINK_REJECTED');
    if (info.isDirectory()) {
      const nested = await illustrationFiles(absolute);
      files.push(...nested.map(f => ({ ...f, path: `${path}/${f.path}` })).filter(f => !/^public\/(?:data\/(?:catalog|exercise-illustrations)\.json|media\/(?:exercises|illustrations)\/)/.test(f.path)));
    } else { const bytes = await readFile(absolute); files.push({ path, sha256: hash(bytes), size: bytes.length }); }
  }
  return files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
async function confined(root, path) {
  const actual = await realpath(resolve(root, path));
  if (!actual.startsWith(root + sep)) fail('ILLUSTRATION_PREVIEW_PATH_INVALID');
  return actual;
}
async function checkEvidence(directory, registry, evidence) {
  if (!Array.isArray(evidence) || evidence.length !== registry.entries.length || new Set(evidence.map(e => e.id)).size !== evidence.length) fail('ILLUSTRATION_REVIEW_PROOF_INVALID');
  const expectedAssets = registry.entries.map(e => ({ path: e.image.src.slice('/media/illustrations/'.length), sha256: e.image.sha256 })).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const actualAssets = (await illustrationFiles(join(directory, 'assets'))).map(({ path, sha256 }) => ({ path, sha256 }));
  if (!same(expectedAssets, actualAssets)) fail('ILLUSTRATION_ASSETS_CHANGED');
  for (const entry of registry.entries) {
    const e = evidence.find(e => e.id === entry.id);
    if (!e) fail('ILLUSTRATION_REVIEW_PROOF_INVALID');
    const files = {};
    for (const field of ['record', 'job', 'answer', 'stream']) {
      const path = await confined(directory, e[field].path), bytes = await readFile(path);
      if (hash(bytes) !== e[field].sha256) fail('ILLUSTRATION_REVIEW_CHANGED');
      files[field] = field === 'stream' ? bytes.toString('utf8') : JSON.parse(bytes);
    }
    const image = await confined(directory, `assets/${entry.image.src.slice('/media/illustrations/'.length)}`);
    const bytes = await readFile(image);
    const review = verifyReviewedIllustration({ ...files, bytes });
    if (files.record.id !== entry.id || hash(bytes) !== entry.image.sha256 || review.imageSha256 !== entry.image.sha256) fail('ILLUSTRATION_REVIEW_PROOF_INVALID');
    const record = files.record, c = record.classification;
    const expected = { id: record.id, name: record.name, equipment: record.equipment,
      classification: { sourceName: c.sourceName, group: c.group, subgroup: c.subgroup },
      muscles: record.highlights?.map(h => h.muscle) ?? record.brief.muscleHighlights,
      image: { src: illustrationImagePath(record.id, hash(bytes)), sha256: hash(bytes) } };
    if (!same(entry, expected)) fail('ILLUSTRATION_ENTRY_REVIEW_MISMATCH');
  }
}
export async function verifyIllustrationPreview({ rootDir = process.cwd(), manifestPath, digest }) {
  const root = await realpath(rootDir), privateRoot = join(root, 'private-inputs');
  const path = await realpath(resolve(root, manifestPath));
  if (!path.startsWith(privateRoot + sep)) fail('ILLUSTRATION_PREVIEW_PATH_INVALID');
  const manifest = await json(path), { compositeDigest, ...body } = manifest;
  if (!/^[a-f0-9]{64}$/.test(digest) || digest !== compositeDigest || hash(stableJsonStringify(body)) !== digest) fail('ILLUSTRATION_PREVIEW_DIGEST_MISMATCH');
  if (manifest.illustrationPreviewVersion !== 1 || manifest.state !== 'AWAITING_HUI_PREVIEW_APPROVAL') fail('ILLUSTRATION_PREVIEW_INVALID');
  const directory = await confined(privateRoot, relative(privateRoot, resolve(root, manifest.directory)));
  if (path !== join(directory, 'manifest.json')) fail('ILLUSTRATION_PREVIEW_PATH_INVALID');
  if (!same(manifest.inputs, await illustrationInputs(root))) fail('ILLUSTRATION_INPUTS_CHANGED');
  if (!same(manifest.builtClientFiles, await illustrationFiles(join(directory, 'site/client')))) fail('ILLUSTRATION_PREVIEW_CHANGED');
  await checkEvidence(directory, manifest.registry, manifest.evidence);
  return manifest;
}

// One-time import of the existing eleven-image experiment. Originals remain intact.
export async function prepareIllustrationPreview({ rootDir = process.cwd(), spikeRoot }) {
  const root = await realpath(rootDir), spike = await realpath(spikeRoot);
  const old = join(spike, 'private-inputs/illustration-spike'), index = await json(join(old, 'round-3/index.json'));
  if (index.ids.length !== 11 || new Set(index.ids).size !== 11) fail('ILLUSTRATION_INTEGRATION_SCOPE');
  const inputs = await illustrationInputs(root);
  const parent = join(root, 'private-inputs/illustration-integration'); await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(join(parent, 'preview-'));
  const registry = { registryVersion: 1, approval: null, entries: [] }, evidence = [];
  try {
    for (const id of index.ids) {
      const recordBytes = await readFile(join(old, 'round-3/records', `${encodeURIComponent(id)}.json`)), record = JSON.parse(recordBytes);
      const bytes = await readFile(record.candidatePath), imageSha = hash(bytes), review = record.run.attempts.at(-1).roundTwoReview;
      const job = [...record.reviewJobs].reverse().find(j => j.images?.some(i => i.sha256 === imageSha));
      if (!job || review.imageSha256 !== imageSha) fail('ILLUSTRATION_REVIEW_PROOF_INVALID');
      const jobDirectory = join(old, 'live/jobs', job.jobId);
      const archived = { record: recordBytes, job: await readFile(join(jobDirectory, 'job.json')), answer: await readFile(join(jobDirectory, 'answer.json')), stream: await readFile(join(jobDirectory, 'stream.ndjson')) };
      verifyReviewedIllustration({ record, bytes, job: JSON.parse(archived.job), answer: JSON.parse(archived.answer), stream: archived.stream.toString('utf8') });
      const target = join(directory, 'evidence', encodeURIComponent(id)); await mkdir(target, { recursive: true });
      const proof = { id };
      for (const [field, data] of Object.entries(archived)) {
        const name = `${field}.${field === 'stream' ? 'ndjson' : 'json'}`, path = join(target, name); await writeFile(path, data);
        proof[field] = { path: relative(directory, path).split(sep).join('/'), sha256: hash(data) };
      }
      evidence.push(proof);
      const c = record.classification, src = illustrationImagePath(id, imageSha);
      registry.entries.push({ id, name: record.name, equipment: record.equipment,
        classification: { sourceName: c.sourceName, group: c.group, subgroup: c.subgroup },
        muscles: record.highlights?.map(h => h.muscle) ?? record.brief.muscleHighlights, image: { src, sha256: imageSha } });
      const asset = join(directory, 'assets', src.slice('/media/illustrations/'.length)); await mkdir(resolve(asset, '..'), { recursive: true }); await writeFile(asset, bytes);
    }
    const routines = [];
    for (const name of await readdir(join(root, 'data/routines'))) if (name.endsWith('.json')) routines.push(await json(join(root, 'data/routines', name)));
    validateIllustrationRegistry(registry, { sourceEntries: routineExerciseEntries(routines), allowUnapproved: true });
    await checkEvidence(directory, registry, evidence);
    const candidate = { registry, assetRoot: join(directory, 'assets') };
    await buildIsolatedSite({ projectRoot: root, outputDirectory: join(directory, 'site'), catalog: true, illustrationCandidate: candidate });
    await buildIsolatedSite({ projectRoot: root, outputDirectory: join(directory, 'rebuild'), catalog: true, illustrationCandidate: candidate });
    const builtClientFiles = await illustrationFiles(join(directory, 'site/client'));
    if (!same(builtClientFiles, await illustrationFiles(join(directory, 'rebuild/client')))) fail('ILLUSTRATION_REBUILD_MISMATCH');
    await rm(join(directory, 'rebuild'), { recursive: true, force: true });
    if (!same(inputs, await illustrationInputs(root))) fail('ILLUSTRATION_INPUTS_CHANGED');
    const body = { illustrationPreviewVersion: 1, state: 'AWAITING_HUI_PREVIEW_APPROVAL', directory: relative(root, directory), inputs, registry, evidence, builtClientFiles };
    const manifest = { ...body, compositeDigest: hash(stableJsonStringify(body)) };
    const manifestPath = join(directory, 'manifest.json'); await writeFile(manifestPath, stableJsonStringify(manifest));
    return { manifestPath: relative(root, manifestPath), compositeDigest: manifest.compositeDigest, count: registry.entries.length };
  } catch (e) { await rm(directory, { recursive: true, force: true }); throw e; }
}

export async function promoteIllustrationPreview({ rootDir = process.cwd(), manifestPath, digest, approval }) {
  if (approval?.approvedBy !== 'Hui' || approval.previewDigest !== digest || typeof approval.approvalRef !== 'string' || !approval.approvalRef.trim()) fail('ILLUSTRATION_HUI_APPROVAL_REQUIRED');
  const manifest = await verifyIllustrationPreview({ rootDir, manifestPath, digest });
  const root = await realpath(rootDir), directory = join(root, manifest.directory);
  // The bounded integration replaces only the initial empty illustration registry.
  const registryPath = join(root, 'content/exercise-illustrations.json'), original = await readFile(registryPath);
  if (JSON.parse(original).entries.length) fail('ILLUSTRATION_INTEGRATION_ALREADY_PUBLISHED');
  const assets = join(root, 'content/illustration-assets');
  try { await lstat(assets); fail('ILLUSTRATION_ASSET_DIRECTORY_EXISTS'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const registry = { ...manifest.registry, approval: { mode: 'direct_hui', approvedBy: 'Hui', approvedAt: new Date().toISOString(), previewDigest: digest, entrySetSha256: illustrationEntrySetHash(manifest.registry.entries) } };
  const temp = await mkdtemp(join(tmpdir(), 'gym-illustration-promote-'));
  let wrote = false;
  try {
    wrote = true; await cp(join(directory, 'assets'), assets, { recursive: true });
    await writeFile(`${registryPath}.tmp`, stableJsonStringify(registry)); await rename(`${registryPath}.tmp`, registryPath);
    await buildIsolatedSite({ projectRoot: root, outputDirectory: join(temp, 'site'), catalog: true });
    if (!same(manifest.builtClientFiles, await illustrationFiles(join(temp, 'site/client')))) fail('ILLUSTRATION_PROMOTION_REBUILD_MISMATCH');
    await writeFile(join(directory, 'hui-approval.json'), stableJsonStringify({ ...approval, approvedAt: registry.approval.approvedAt }));
    return { count: registry.entries.length, compositeDigest: digest, state: 'PROMOTED_LOCALLY' };
  } catch (e) {
    if (wrote) { await writeFile(registryPath, original); await rm(assets, { recursive: true, force: true }); }
    throw e;
  } finally { await rm(`${registryPath}.tmp`, { force: true }); await rm(temp, { recursive: true, force: true }); }
}
