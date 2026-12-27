// Rehearse the light APK's exact catalog export without writing a feed or using a key.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportLibrary } from '../android/catalog.mjs';

const scratch = await mkdtemp(join(tmpdir(), 'gym-coach-seed-'));
try {
  const dest = join(scratch, 'assets');
  const body = await exportLibrary(process.cwd(), dest, { mode: 'light' });
  const { entries } = JSON.parse(await readFile(join(dest, 'library.json'), 'utf8'));
  const [, , revision, , count] = body.split('\n', 5);
  if (Number(count) !== entries.length) throw new Error('Android seed count mismatch');
  console.log(`Verified Android seed revision ${revision}: ${count} exercises. No APK or live feed written.`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
