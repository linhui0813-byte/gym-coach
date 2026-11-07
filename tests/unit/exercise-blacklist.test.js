import { describe, expect, it } from 'vitest';
import { illustrationDisplayManifest, illustrationEntrySetHash } from '../../scripts/lib/illustration-catalog.mjs';

const makeId = n => `spike-00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const names = ['Standing cable pull-through', 'Glute bridge', 'Cable row'];
function registry() {
  const entries = names.map((name, index) => ({ id: makeId(index + 1), name, equipment: 'Machine', classification: { sourceName: name, group: 'glutes', subgroup: null }, muscles: ['Gluteus maximus'], image: { src: `/media/illustrations/${makeId(index + 1)}/v1-${'a'.repeat(12)}.png`, sha256: 'a'.repeat(64) } }));
  return { registryVersion: 1, entries, approval: { mode: 'direct_hui', approvedBy: 'Hui', approvedAt: '2026-11-07T00:00:00Z', previewDigest: 'b'.repeat(64), entrySetSha256: illustrationEntrySetHash(entries) } };
}
const exclusion = (id = makeId(1), name = names[0]) => ({ id, name, aliases: ['Cable pull-through'], excludedBy: 'Hui', excludedAt: '2026-11-07', reason: 'Hui requested removal from Exercises library.' });
const policy = entries => ({ blacklistVersion: 1, entries });
const display = (r, blacklist) => illustrationDisplayManifest(r, { blacklist }).entries;

describe('exercise blacklist projection', () => {
  it('excludes a permanent ID even if its current name changes, preserving other entries and the approved source', () => {
    const r = registry(), before = structuredClone(r);
    const result = display(r, policy([exclusion(makeId(1), 'Previous display name')]));
    expect(result.map(e => e.name)).toEqual(names.slice(1));
    expect(result).toEqual(display(r).slice(1));
    expect(r).toEqual(before);
  });
  it.each(['STANDING CABLE PULL THROUGH', 'standing cable pull–through', ' Cable Pull-through '])('blocks known name or alias variants under another ID: %s', name => {
    const r = registry(); r.entries[0].name = name; r.entries[0].classification.sourceName = name;
    r.approval.entrySetSha256 = illustrationEntrySetHash(r.entries);
    expect(display(r, policy([exclusion(makeId(99))])).map(e => e.name)).toEqual(names.slice(1));
  });
  it('preserves exact order and data for every subset, and repeated projection never changes the source', () => {
    const r = registry(), before = structuredClone(r), original = display(r);
    for (let mask = 0; mask < 8; mask++) {
      const blocked = r.entries.filter((_, i) => mask & (1 << i));
      const blacklist = policy(blocked.map(e => ({ ...exclusion(e.id, e.name), aliases: [] })));
      const expected = original.filter((_, i) => !(mask & (1 << i)));
      expect(display(r, blacklist)).toEqual(expected);
      expect(display(r, blacklist)).toEqual(expected);
    }
    expect(r).toEqual(before);
  });
  it.each([null, {}, { blacklistVersion: 2, entries: [] }, policy([{}]), policy([{ ...exclusion(), id: 'invalid' }]), policy([{ ...exclusion(), excludedBy: 'cto' }]), policy([{ ...exclusion(), excludedAt: 'not-a-date' }]), policy([{ ...exclusion(), aliases: [null] }]), policy([exclusion(), exclusion()])])('fails closed on malformed exclusion data %#', blacklist => {
    expect(() => display(registry(), blacklist)).toThrow('EXERCISE_BLACKLIST_INVALID');
  });
  it('keeps the original approval requirement even when every entry is excluded', () => {
    const r = registry(); r.approval = null;
    const blacklist = policy(r.entries.map(e => ({ ...exclusion(e.id, e.name), aliases: [] })));
    expect(() => display(r, blacklist)).toThrow('ILLUSTRATION_APPROVAL_REQUIRED');
  });
});
