import { afterEach, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRepository } from '../../scripts/lib/content-pipeline.mjs';
import { routineFixture, sourceRegistry } from '../helpers/routine-fixtures.js';

const roots = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });

async function fixture() {
  const rootDir = await mkdtemp(join(tmpdir(), 'android-source-'));
  roots.push(rootDir);
  const put = async (file, data) => writeFile(join(rootDir, file), JSON.stringify(data));
  await mkdir(join(rootDir, 'content'));
  await mkdir(join(rootDir, 'data/routines'), { recursive: true });
  const routine = routineFixture({ status: 'published' });
  await put('data/routines/circuit-routine.json', routine);
  await put('content/sources.json', sourceRegistry());
  await put('content/vocabularies.json', JSON.parse(await readFile('content/vocabularies.json')));
  await put('content/exercise-blacklist.json', { blacklistVersion: 1, entries: [] });
  await put('content/exercise-illustrations.json', { registryVersion: 1, approval: null, entries: [] });
  return { rootDir, put, routine };
}

it('validates Android sources without a website, video stills or a launch policy', async () => {
  const { rootDir, routine } = await fixture();
  expect((await validateRepository({ rootDir })).routines).toEqual([routine]);
});

it('rejects revoked approval, stale vocabulary, duplicate video and misnamed sources', async () => {
  const { rootDir, put, routine } = await fixture();
  const check = () => validateRepository({ rootDir });
  await put('content/sources.json', sourceRegistry({ status: 'revoked' }));
  await expect(check()).rejects.toThrow('SOURCE_NOT_APPROVED');
  await put('content/sources.json', sourceRegistry());
  await put('content/vocabularies.json', { vocabularyVersion: 1, workoutTypes: [] });
  await expect(check()).rejects.toThrow('VOCABULARY_UNKNOWN');
  await put('content/vocabularies.json', JSON.parse(await readFile('content/vocabularies.json')));
  await put('data/routines/second.json', { ...routine, id: 'second' });
  await expect(check()).rejects.toThrow('DUPLICATE_VIDEO_ID');
  await put('content/sources.json', sourceRegistry({ allowMultipleRoutines: true }));
  await put('data/routines/second.json', { ...routine, id: 'third' });
  await expect(check()).rejects.toThrow('ROUTINE_FILENAME_MISMATCH');
});

it('rejects a missing registry or exclusion list rather than assuming no exclusions', async () => {
  for (const file of ['exercise-blacklist', 'exercise-illustrations']) {
    const { rootDir } = await fixture();
    await rm(join(rootDir, `content/${file}.json`));
    await expect(validateRepository({ rootDir })).rejects.toThrow(`${file}.json`);
  }
});

it('distinguishes invalid JSON, invalid registries, invalid routines and duplicate source IDs', async () => {
  const { rootDir, put, routine } = await fixture();
  const check = () => validateRepository({ rootDir });
  await writeFile(join(rootDir, 'content/sources.json'), '{bad');
  await expect(check()).rejects.toThrow('sources_JSON_INVALID');
  await put('content/sources.json', { registryVersion: 2 });
  await expect(check()).rejects.toThrow('SOURCE_REGISTRY_INVALID');
  await put('content/sources.json', sourceRegistry());
  await put('data/routines/circuit-routine.json', { ...routine, status: 'draft' });
  await expect(check()).rejects.toThrow('ROUTINE_INVALID');
  await put('data/routines/circuit-routine.json', routine);
  await put('data/routines/duplicate.json', routine);
  await expect(check()).rejects.toThrow('DUPLICATE_ROUTINE_ID');
});
