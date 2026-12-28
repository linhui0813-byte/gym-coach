import { spawnSync } from 'node:child_process';

// Only inputs compiled by javac/aapt2. In particular android/test also contains
// scripts used by the release builder; it isn't safe to exempt the directory.
const java = /^android\/src\/[A-Za-z_$][A-Za-z0-9_$]*\.java$/;
const xml = /^android\/res\/(?:anim|animator|color|drawable|font|interpolator|layout|menu|mipmap|navigation|raw|transition|values|xml)(?:-[a-zA-Z0-9+]+)*\/[a-z][a-z0-9_]*\.xml$/;
const test = /^(?:android\/test\/[A-Za-z_$][A-Za-z0-9_$]*\.java|(?:android\/test|tests\/(?:integration|unit))\/[\w-]+\.test\.m?js)$/;
const docs = /^(?:CHANGELOG|README|android\/README|(?:docs|android\/decisions)\/(?:[\w-]+\/)*[\w.-]+)\.md$/;

export function appChange(paths) {
  if (!Array.isArray(paths)) return false;
  let app = false;
  for (const path of paths) {
    if (typeof path !== 'string') return false;
    if (path === 'android/AndroidManifest.xml' || java.test(path) || xml.test(path)) app = true;
    else if (!test.test(path) && !docs.test(path)) return false;
  }
  return app;
}

function requireProof(valid, why) {
  if (!valid) throw new Error(`Ship proof: ${why}`);
}

const oid = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

function validate({ base, sha, before, done, items }) {
  requireProof([base, sha, before, done].every(oid), 'invalid batch commits');
  requireProof(Array.isArray(items) && items.length > 0, 'empty batch');
  let previous = 0;
  for (const { id, branch, head, merge } of items) {
    requireProof(typeof id === 'string' && /^GC[1-9]\d*$/.test(id), 'invalid item ID');
    const number = Number(id.slice(2));
    requireProof(Number.isSafeInteger(number) && number > previous, 'duplicate or unordered items');
    previous = number;
    requireProof(typeof branch === 'string' && branch.startsWith(`factory/${id}-`) &&
      /^factory\/GC\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branch), 'invalid item branch');
    requireProof(oid(head) && oid(merge), 'invalid item commits');
  }
  requireProof(sha === items.at(-1).merge, 'incomplete batch');
}

// The mirror, Git executable and local config are trusted, not the objects in
// the mirror. No checkout, inherited Git overrides, credentials or lazy fetch.
function mirror(repo) {
  const env = {
    PATH: process.env.PATH, LC_ALL: 'C', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '', GIT_ATTR_NOSYSTEM: '1'
  };
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const git = (...args) => {
    const result = spawnSync('git', ['--git-dir=.', '-c', 'core.hooksPath=/dev/null', ...args],
      { cwd: repo, env, timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
    requireProof(!result.error && result.status === 0, `git ${args[0]} failed`);
    return decoder.decode(result.stdout);
  };
  requireProof(git('rev-parse', '--is-bare-repository', '--is-shallow-repository') === 'true\nfalse\n',
    'need a complete bare mirror');
  return git;
}

function remote(git, name) {
  const sha = git('show-ref', '--verify', '--hash', `refs/remotes/origin/${name}`).trimEnd();
  requireProof(oid(sha), 'invalid tracking ref');
  return sha;
}

function commit(git, sha, expectedParents) {
  const [actual, parents, tree, subject] = git('log', '-1', '--format=%H%x00%P%x00%T%x00%s', sha, '--').split('\0');
  requireProof(actual === sha && parents === expectedParents.join(' ') && oid(tree), 'wrong commit or parents');
  return { tree, subject };
}

// Do not let quoting, rename detection, mode-only changes, submodules or
// symlinks disguise what was added or removed on either side of a diff.
function changes(git, from, to) {
  const fields = git('diff-tree', '-r', '-z', '--raw', '--no-commit-id', '--no-abbrev', '--no-renames',
    '--no-ext-diff', '--no-textconv', '--ignore-submodules=none', from, to, '--').split('\0');
  requireProof(fields.pop() === '' && fields.length % 2 === 0, 'incomplete diff');
  const files = new Map();
  for (let i = 0; i < fields.length; i += 2) {
    const path = fields[i + 1];
    const [oldMode, newMode, oldId, newId, status] = fields[i].slice(1).split(' ');
    requireProof(!files.has(path) && oid(oldId) && oid(newId) && oldId !== newId &&
      oldMode === (status === 'A' ? '000000' : '100644') && newMode === (status === 'D' ? '000000' : '100644'),
    'invalid file change');
    files.set(path, { status, oldId, newId });
  }
  return files;
}

function card({ branch, head, merge }, ready, done) {
  requireProof(done.startsWith(ready) && ready.endsWith('\n') && !/[\0\r]/.test(done), 'rewritten card');
  const front = ready.match(/^---\nbranch: ([^\n]+)\n(?:round: [1-9]\d*\n)?---\n/);
  requireProof(front?.[1] === branch, 'wrong card branch');
  requireProof(!/^\s*(?:workflow|drawing-state|(?:[\w-]+-)?hold|blocked|stop)\s*:/im.test(done), 'held or drawing item');

  // Previous rounds can have different heads and verdicts. Do not combine
  // fields across sections, or count an earlier pass after a failed re-review.
  const review = ready.slice(ready.lastIndexOf('\n## '));
  requireProof(/^\n## factory · review · \d{4}-\d\d-\d\d \d\d:\d\d\n/.test(review), 'missing final review');
  const fields = review.split('\n').filter(line => /^\s*(?:head|verdict)\s*:/i.test(line));
  requireProof(fields.length === 2 && fields[0] === `head: ${head}` && fields[1] === 'verdict: pass', 'not reviewed at head');

  const report = done.slice(ready.length);
  requireProof(/^\n*## factory · \d{4}-\d\d-\d\d \d\d:\d\d\n/.test(report) &&
    report.trimStart().split('\n## ').length === 1 && !/^\s*(?:head|verdict|branch)\s*:/im.test(report) &&
    new RegExp(`\\b${merge}\\b`).test(report), 'missing or ambiguous Ship report');
}

function verifyBoard(git, { before, done, items }) {
  commit(git, done, [before]);
  const current = remote(git, 'factory_board');
  if (current !== done) {
    git('merge-base', '--is-ancestor', done, current);
    requireProof(!git('log', '-1', '--full-history', '--format=%H', `${done}..${current}`, '--', '.',
      ':(exclude).factory/board.txt'), 'board changed after Done');
  }
  const files = changes(git, before, done);
  requireProof(files.size === items.length * 2, 'partial or unrelated board changes');
  const names = git('ls-tree', '-r', '-z', '--name-only', before, '--', '.factory').split('\0');
  for (const item of items) {
    const name = `${item.branch.slice('factory/'.length)}.md`;
    const removed = files.get(`.factory/ready/${name}`);
    const added = files.get(`.factory/done/${name}`);
    requireProof(removed?.status === 'D' && added?.status === 'A', 'not a Ready to Done move');
    const sameId = new RegExp(`^\\.factory/[^/]+/${item.id}(?:-|\\.)`);
    requireProof(names.filter(path => sameId.test(path)).length === 1, 'duplicate card');
    card(item, git('cat-file', 'blob', removed.oldId), git('cat-file', 'blob', added.newId));
  }
}

// The controller authenticates this exact batch and checks live ref freshness.
// This proof uses only the corresponding local snapshot of the remote refs.
export function verifyBatch(repo, batch) {
  validate(batch);
  const { base, sha, items } = batch;
  const git = mirror(repo);
  requireProof(remote(git, 'main') === sha, 'main moved');
  verifyBoard(git, batch);
  const appDiff = (from, to) => requireProof(appChange([...changes(git, from, to).keys()]), 'not an app-only change');
  let previous = base;
  for (const { id, branch, head, merge } of items) {
    requireProof(remote(git, branch) === head, 'item moved');
    const { tree, subject } = commit(git, merge, [previous, head]);
    requireProof(subject.startsWith(`[CF-Pages-Skip] Merge ${id}: `), 'wrong Ship subject');
    const fork = git('merge-base', '--all', previous, head).trimEnd();
    requireProof(oid(fork), 'ambiguous item base');
    appDiff(fork, head);
    requireProof(git('merge-tree', '--write-tree', previous, head) === `${tree}\n`, 'unreviewed merge edits');
    appDiff(previous, merge);
    previous = merge;
  }
  appDiff(base, sha);
  return true;
}
