import { expect, it } from 'vitest';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { exportLibrary } from '../../android/catalog.mjs';

it('separates every approved PNG from the Android catalog and pins deterministic bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'android-assets-'));
  try {
    const dest = join(dir, 'light');
    const payload = await exportLibrary(process.cwd(), dest, { mode: 'light' });
    expect(await readdir(dest)).toEqual(['library.json']);
    const { entries } = JSON.parse(await readFile(join(dest, 'library.json')));
    const [format, app, version, catalog, count, ...rows] = payload.trimEnd().split('\n');
    expect(format).toBe('gym-coach-illustrations-v1');
    expect(app).toBe('io.github.linhui0813byte.gymcoach');
    expect(version).toMatch(/^[1-9][0-9]*$/);
    expect(catalog).toMatch(/^[0-9a-f]{64}$/);
    expect(+count).toBe(entries.length);
    expect(rows.map(r => r.split('\t')[0])).toEqual(entries.map(e => e.sourceKey).sort());
    for (const row of rows) {
      const [id, asset, hash, size, url] = row.split('\t');
      const { image } = entries.find(e => e.sourceKey === id);
      expect(asset).toBe(image.src.slice('/media/illustrations/'.length));
      const bytes = await readFile(join('content/illustration-assets', asset));
      expect(hash).toBe(createHash('sha256').update(bytes).digest('hex'));
      expect(hash).toBe(image.sha256);
      expect(+size).toBe(bytes.length);
      expect(url).toMatch(/^https:\/\/raw\.githubusercontent\.com\/linhui0813-byte\/gym-coach\/[a-f0-9]{40}\/content\/illustration-assets\//);
      expect(url.endsWith('/' + asset)).toBe(true);
    }
    expect(await exportLibrary(process.cwd(), join(dir, 'again'), { mode: 'light' })).toBe(payload);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);
