import { afterEach, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const policy = existsSync('android/delivery/policy.mjs')
  ? await import(/* @vite-ignore */ ('../../android/delivery/' + 'policy.mjs')) : null;
const roots = [];
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// Real objects and remote-tracking refs, no checkout or network. Construct the
// expected merge trees by hand, independently of Git's automatic merge result.
function ship({ first, second, amend, board, headParent, ids = ['GC23', 'GC24'] } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'ship-proof-'));
  roots.push(repo);
  const env = {
    PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid'
  };
  const git = (args, input) => execFileSync('git', args, { cwd: repo, env, input, encoding: 'utf8' }).trim();
  git(['init', '--bare', '-q', '--object-format=sha1']);
  const ref = (name, sha) => git(['update-ref', `refs/remotes/origin/${name}`, sha]);
  function snapshot(parents, files, subject = 'Fixture') {
    git(['read-tree', parents[0] ?? '--empty']);
    const entries = Object.entries(files).map(([path, data]) => {
      if (data === null) return `0 ${'0'.repeat(40)}\t${path}\0`;
      const [mode, text] = Array.isArray(data) ? data : ['100644', data];
      return `${mode} ${git(['hash-object', '-w', '--stdin'], text)}\t${path}\0`;
    });
    git(['update-index', '-z', '--index-info'], entries.join(''));
    const tree = git(['write-tree']);
    return git(['commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', subject]);
  }
  const base = snapshot([], { 'android/src/Coach.java': 'class Coach {}' });
  let sha = base;
  const ready = { '.factory/board.txt': 'Ready' };
  const moves = {};
  const items = ids.map((id, i) => {
    const name = `${id}-item`;
    const branch = `factory/${name}`;
    const changes = i === 0 ? first ?? { 'android/src/Tab.java': 'class Tab {}' }
      : second ?? { 'android/res/values/styles.xml': '<resources/>', 'CHANGELOG.md': 'Style' };
    const head = snapshot([headParent?.(i, base, sha) ?? base], changes, id);
    ref(branch, head);
    const subject = `[CF-Pages-Skip] Merge ${id}: UI`;
    const merge = snapshot(...(amend?.(i, sha, head, changes, subject) ?? [[sha, head], changes, subject]));
    sha = merge;
    const path = `.factory/ready/${name}.md`;
    const review = `## factory · review · 2026-12-28 09:45\nhead: ${head}\nverdict: pass\nnotes:\n- Verified.\n`;
    ready[path] = `---\nbranch: ${branch}\nround: 2\n---\n# UI\n\n## factory · review · 2026-12-27 12:00\nhead: ${base}\nverdict: fix\n\n${review}`;
    moves[path] = null;
    moves[`.factory/done/${name}.md`] = ready[path] + `\n## factory · 2026-12-28 10:00\n\nMerged ${id} into main at \`${merge}\`.\n`;
    return { id, head, branch, merge };
  });
  board?.(ready, moves, items);
  const before = snapshot([], ready);
  const done = snapshot([before], moves);
  ref('main', sha);
  ref('factory_board', done);
  const batch = { base, sha, before, done, items };
  const check = (overrides = {}) => policy?.verifyBatch(repo, { ...batch, ...overrides }) ?? false;
  return { check, batch, ref, snapshot };
}

it('proves both merges and the complete move, also after the board summary is regenerated', () => {
  const { check, batch, snapshot, ref } = ship({ ids: ['GC99', 'GC100'] });
  expect(check()).toBe(true);
  const regenerated = snapshot([batch.done], { '.factory/board.txt': 'Done' });
  ref('factory_board', regenerated);
  expect(check()).toBe(true);
  expect(() => check({ done: regenerated })).toThrow();
  ref('factory_board', snapshot([regenerated], { '.factory/done/GC99-item.md': 'revoked' }));
  expect(() => check()).toThrow();
});

it('requires unchanged tracking refs and exact authenticated object IDs, not Git expressions', () => {
  const { check, batch, ref } = ship();
  for (const field of ['base', 'sha', 'before', 'done']) {
    for (const bad of [batch[field].slice(0, 12), `${batch[field]}^0`, '--help']) {
      expect(() => check({ [field]: bad })).toThrow();
    }
  }
  const [first, last] = batch.items;
  for (const items of [[], [last], [first, first], [last, first], [first, { ...last, branch: first.branch }],
    [first, { ...last, head: `${last.head}^0` }], [{ ...first, merge: first.merge.slice(0, 12) }, last]]) {
    expect(() => check({ items })).toThrow();
  }
  for (const [branch, expected] of [['main', batch.sha], ['factory_board', batch.done],
    ...batch.items.map(item => [item.branch, item.head])]) {
    ref(branch, batch.base);
    expect(() => check()).toThrow();
    ref(branch, expected);
  }
  expect(check()).toBe(true);
});

const readyPath = '.factory/ready/GC23-item.md';
const donePath = '.factory/done/GC23-item.md';
it.each([
  ['later rejection', text => text + '\n## factory · review · 2026-12-28 09:50\nverdict: fix\n'],
  ['wrong reviewed head', (text, items) => text.replace(items[0].head, items[1].head)],
  ['contradictory verdicts', text => text + 'verdict: fix\n'],
  ['extra head', text => text + 'head: revoked\n'],
  ['mismatched card branch', text => text.replace('GC23-item', 'GC23-other')],
  ['hold', text => text.replace('round:', 'hold: yes\nround:')],
  ['exercise drawing', text => text.replace('# UI', '# UI\nworkflow: exercise-drawing')]
])('refuses ready evidence with %s even when carried into done verbatim', (_, edit) => {
  const { check } = ship({ board(ready, moves, items) {
    const text = edit(ready[readyPath], items);
    moves[donePath] = text + moves[donePath].slice(ready[readyPath].length);
    ready[readyPath] = text;
  } });
  expect(() => check()).toThrow();
});

it.each([
  ['copy instead of move', (_, moves) => { delete moves[readyPath]; }],
  ['missing Done', (_, moves) => { delete moves[donePath]; }],
  ['another card', (_, moves) => { moves['.factory/done/GC25-extra.md'] = 'Extra'; }],
  ['duplicate ID', ready => { ready['.factory/ready/GC23-second.md'] = 'Another'; }],
  ['rewritten review', (_, moves) => { moves[donePath] = moves[donePath].replace('Verified.', 'Edited.'); }],
  ['no Factory section', (_, moves) => { moves[donePath] = moves[donePath].replace('## factory · 2026', '## Other · 2026'); }],
  ['longer hash', (_, moves, [item]) => { moves[donePath] = moves[donePath].replace(item.merge, item.merge + '1'); }],
  ['post-review hold', (_, moves) => { moves[donePath] += 'hold: true\n'; }],
  ['replacement verdict', (_, moves) => { moves[donePath] += '\n## factory · review · 2026-12-28 10:01\nverdict: fix\n'; }]
])('rejects a corrupted board transition: %s', (_, board) => {
  const { check } = ship({ board });
  expect(() => check()).toThrow();
});

it.each([
  ['extra app code despite correct parents', (prev, head, files, subject) => [[prev, head], { ...files, 'android/src/Extra.java': 'class Extra {}' }, subject]],
  ['wrong parent order', (prev, head, files, subject) => [[head, prev], { 'android/src/Coach.java': 'class Coach {}' }, subject]],
  ['missing parent', (prev, head, files, subject) => [[prev], files, subject]],
  ['missing Ship prefix', (prev, head, files) => [[prev, head], files, 'Merge GC23: UI']]
])('rejects a forged intermediate merge: %s', (_, change) => {
  const { check } = ship({ amend: (i, ...args) => i === 0 ? change(...args) : null });
  expect(() => check()).toThrow();
});

it.each([
  ['test-only item', { 'android/test/Test.java': 'class Test {}' }],
  ['catalog mixed in', { 'android/src/T.java': 'class T {}', 'android/resources.json': '{}' }],
  ['non-file source', { 'android/src/T.java': ['120000', '../tools/T.java'] }],
  ['newline path', { 'android/src/T.java\nandroid/src/X.java': 'bogus' }],
  ['no additional app change', { 'android/src/Tab.java': 'class Tab {}', 'README.md': 'Only docs' }]
])('requires an app change in every item and merge: %s', (_, second) => {
  const { check } = ship({ second });
  expect(() => check()).toThrow();
});

it('accepts manifest, Java and XML but adding any unclassified path blocks the batch in either order', () => {
  for (const app of ['android/AndroidManifest.xml', 'android/src/Coach.java', 'android/res/values-night/styles.xml']) {
    expect(policy?.appChange([app, 'README.md', 'android/test/CoachTest.java'])).toBe(true);
    for (const other of ['android/src/.Hidden.java', 'android/src/nested/X.java', 'android/src/../tools/X.java',
      'android/test/apk.mjs', 'android/res/../a.xml', 'android/res/raw/a.png', 'android/catalog.mjs', '.gitattributes']) {
      expect(policy.appChange([app, other])).toBe(false);
      expect(policy.appChange([other, app])).toBe(false);
    }
  }
});

it('does not let a matching chain and board override numeric Ship order', () => {
  const { check } = ship({ ids: ['GC100', 'GC99'] });
  expect(() => check()).toThrow();
});

it('rejects two real app edits which cancel out across the batch', () => {
  const { check } = ship({ second: { 'android/src/Tab.java': null },
    headParent: (i, base, prev) => i ? prev : base });
  expect(() => check()).toThrow();
});

it('requires Done to have exactly the attested parent, not just a matching diff', () => {
  const { check, batch, snapshot, ref } = ship({ ids: ['GC23'] });
  expect(check()).toBe(true);
  const before = snapshot([batch.before], {});
  const done = snapshot([batch.done, before], {});
  ref('factory_board', done);
  expect(() => check({ done, before })).toThrow();
});
