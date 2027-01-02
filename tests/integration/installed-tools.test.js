import { afterEach, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stage, verifyPair } from '../../android/delivery/package.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const build = 'sdk/build-tools/35.0.0', platform = 'sdk/platforms/android-35/android.jar';
const signer = `${build}/lib/apksigner.jar`, native = `${build}/lib64/libc++.dylib`;
const java = 'jdk/bin/java', vm = 'jdk/lib/server/libjvm.dylib', security = 'jdk/conf/security/java.security';
const commands = [java, 'jdk/bin/javac', 'jdk/bin/jar', ...['aapt2','d8','apksigner','zipalign'].map(n=>`${build}/${n}`)];
const batch = {sha:'a'.repeat(40), code:9, items:[{id:'GC23'}]};
let root;
afterEach(() => rmSync(root, {recursive:true, force:true}));

// Independent approval from the fixture specification, never from the tree under test.
function pin(files) {
  return hash(JSON.stringify(Object.keys(files).sort().map(name => {
    const [bytes, mode] = files[name];
    return [name, mode & 0o111, hash(bytes)];
  })));
}

function fixture() {
  root = mkdtempSync(join(realpathSync.native(tmpdir()), 'gc-tools-'));
  const marker = join(root, 'FAKE-JAVA-RAN'), path = name => join(root, 'install', name);
  const files = {};
  for (const name of commands) files[name] = ['#!/bin/sh\nexit 73\n', 0o700];
  files[java] = [`#!/bin/sh
# TEST ONLY. This is not Java. Record the launch outside private staging and stop.
printf '%s\\n' "$4" "$0" "$JAVA_HOME" "$2" > '${marker.replaceAll("'", "'\\''")}'
exit 73
`, 0o700];
  for (const name of ['jdk/release', security, vm, 'jdk/lib/modules', platform, native, signer,
    `${build}/lib/d8.jar`, `${build}/core-lambda-stubs.jar`]) files[name] = [`fixture: ${name}`, 0o600];
  files['jdk/lib/jspawnhelper'] = ['native helper', 0o711];
  for (const [name, [bytes, mode]] of Object.entries(files)) {
    mkdirSync(dirname(path(name)), {recursive:true});
    writeFileSync(path(name), bytes);
    chmodSync(path(name), mode);
  }
  symlinkSync(path(platform), path('sdk/unrelated'));
  const history = join(root,'history'), scratch = join(root,'scratch'), hostJar = join(root,'host.jar');
  mkdirSync(history); mkdirSync(scratch); writeFileSync(hostJar, 'fixture host');
  const c = {jdk:path('jdk'), sdk:path('sdk'), toolDigest:pin(files), history, scratch,
    hostJar, hostDigest:hash('fixture host'), cert:'unused', fingerprint:'0'.repeat(64)};
  return {c, path, files, marker};
}

// Both a correctly blocked launch and our executable throw. Only a launch leaves the marker.
function exercise({c, marker}) {
  let requests = 0;
  const prepare = () => stage(batch, c, () => { requests++; throw Error('no signing'); }, () => {});
  function attempt(run, prior) {
    expect(run).toThrow();
    expect(requests).toBe(0);
    expect(readdirSync(c.history, {recursive:true})).toEqual(prior);
    expect(readdirSync(c.scratch)).toEqual([]);
    if (!existsSync(marker)) return null;
    const [op, launcher, home, cp] = readFileSync(marker, 'utf8').trimEnd().split('\n');
    rmSync(marker);
    return {op, launcher, home, cp};
  }
  const stageResult = attempt(prepare, []);
  mkdirSync(join(c.history, '9'));
  const verify = attempt(() => verifyPair(batch, c), ['9']);
  const recovery = attempt(prepare, ['9']);
  rmSync(join(c.history, '9'), {recursive:true});
  return {stage:stageResult, verify, recovery};
}

function blocked(f) {
  const results = exercise(f);
  expect(Object.keys(results).filter(entry => results[entry]), 'unexpected fake Java launches').toEqual([]);
}

it('reaches the fake launcher with independent approval, blocks drift and admits a restored install', () => {
  const f = fixture();
  const launch = () => expect(Object.values(exercise(f)).map(result => result?.op)).toEqual(['check','verify','verify']);
  launch();
  writeFileSync(f.path(signer), 'changed');
  blocked(f);
  writeFileSync(f.path(signer), f.files[signer][0]);
  launch();
});

it.each([java, 'jdk/bin', vm, 'jdk/lib/server', 'sdk', `${build}/aapt2`, `${build}/lib`, signer, platform])(
  'blocks a same-byte symlink at %s before launch', name => {
    const f = fixture(), file = f.path(name), original = join(root, 'original');
    renameSync(file, original); symlinkSync(original, file);
    blocked(f);
  });

it.each([java, security, signer, `${build}/apksigner`])('blocks hardlinks to %s', name => {
  const f = fixture();
  linkSync(f.path(name), join(root, 'other'));
  blocked(f);
});

it.each(['', 'jdk/bin', 'jdk/lib/server', 'sdk/platforms', `${build}/lib`])(
  'blocks a checkout at install/%s with a directory, worktree file or dangling .git marker', dir => {
    const f = fixture(), git = f.path(`${dir}/.git`);
    mkdirSync(git); blocked(f); rmSync(git, {recursive:true});
    writeFileSync(git, 'gitdir: nowhere\n', {mode:0}); blocked(f); rmSync(git);
    symlinkSync(join(root, 'absent'), git); blocked(f);
  });

it.each([['no approval', f => delete f.c.toolDigest],
  ['wrong digest', f => f.c.toolDigest = '0'.repeat(64)],
  ['uppercase digest', f => f.c.toolDigest = f.c.toolDigest.toUpperCase()],
  ['relative root', f => f.c.sdk = 'sdk'],
  ['noncanonical root', f => f.c.jdk += '/../jdk'],
  ['missing tool', f => rmSync(f.path('jdk/bin/jar'))],
  ['directory in place of JAR', f => { rmSync(f.path(platform)); mkdirSync(f.path(platform)); }],
  ['renamed config', f => renameSync(f.path(security), f.path(security + '.old'))],
  ['executable bits moved', f => chmodSync(f.path(java), 0o711)],
  ['non-executable with matching pin', f => {
    const name = `${build}/zipalign`;
    chmodSync(f.path(name), 0o600); f.files[name][1] = 0o600; f.c.toolDigest = pin(f.files);
  }],
  ...['jdk/release', 'jdk/lib/modules', vm, native, platform, `${build}/lib/d8.jar`, `${build}/d8`]
    .map(name => [`replaced ${name}`, f => writeFileSync(f.path(name), 'changed')])
])('blocks %s before launch without signing or leaving state', (_, change) => {
  const f = fixture(); change(f); blocked(f);
});

it('runs check and verification from private Java homes and private classpaths', () => {
  const f = fixture();
  for (const {launcher, home, cp} of Object.values(exercise(f))) {
    expect(home.startsWith(f.c.scratch + '/')).toBe(true);
    expect(launcher).toBe(join(home, 'bin/java'));
    const paths = cp.split(':');
    expect(paths).toHaveLength(2);
    expect(paths.every(p => p.startsWith(f.c.scratch + '/'))).toBe(true);
    expect(paths[1].endsWith('/lib/apksigner.jar')).toBe(true);
  }
});

it('blocks a symlink above the configured roots, even to a clean installation', () => {
  const f = fixture(), alias = join(root, 'alias');
  symlinkSync(f.path(''), alias);
  f.c.jdk = join(alias, 'jdk');
  blocked(f);
});

it.each(['jdk/release', 'jdk/bin/javac', `${build}/core-lambda-stubs.jar`, `${build}/lib/d8.jar`])(
  'requires %s even with a pin covering the remaining files', name => {
    const f = fixture();
    rmSync(f.path(name)); delete f.files[name]; f.c.toolDigest = pin(f.files);
    blocked(f);
  });

it('snapshots only pinned inputs and keeps their bytes and execute bits after replacement', async () => {
  const {snapshot, toolDigest} = await import('../../android/delivery/installed.mjs');
  const {c, path, files} = fixture();
  const work = mkdtempSync(join(c.scratch, 'private-'));
  expect(toolDigest(c)).toBe(pin(files));
  const copy = snapshot(c, work);
  for (const dir of [copy.jdk, copy.sdk]) {
    expect(realpathSync.native(dir)).toBe(dir);
    expect(dir.startsWith(work + '/')).toBe(true);
    expect(statSync(dir).mode & 0o077).toBe(0);
  }
  expect(existsSync(join(copy.sdk, 'unrelated'))).toBe(false);
  for (const [name, [bytes, mode]] of Object.entries(files)) {
    const [kind, ...parts] = name.split('/');
    const file = join(copy[kind], ...parts);
    writeFileSync(path(name), 'replaced');
    expect(realpathSync.native(file)).toBe(file);
    expect(readFileSync(file, 'utf8')).toBe(bytes);
    expect(statSync(file).mode & 0o111).toBe(mode & 0o111);
  }
  expect(toolDigest(copy)).toBe(c.toolDigest);
  expect(toolDigest(c)).not.toBe(c.toolDigest);
  expect(() => snapshot(c, mkdtempSync(join(c.scratch, 'retry-')))).toThrow();
});

it('refuses aliased or checked-out work directories and non-executable Java even if pinned', async () => {
  const {snapshot, toolDigest} = await import('../../android/delivery/installed.mjs');
  const {c, path, files} = fixture(), work = mkdtempSync(join(c.scratch, 'private-'));
  const alias = join(root, 'alias');
  symlinkSync(work, alias);
  expect(() => snapshot(c, alias)).toThrow();
  mkdirSync(join(work, '.git'));
  expect(() => snapshot(c, work)).toThrow();
  chmodSync(path(java), 0o600); files[java][1] = 0o600;
  expect(() => toolDigest(c)).toThrow();
  expect(() => snapshot({...c, toolDigest:pin(files)}, mkdtempSync(join(c.scratch, 'retry-')))).toThrow();
});

it('refuses a second link to the host JAR inside a checkout even with the same digest', () => {
  const f = fixture(), checkout = join(root, 'checkout');
  mkdirSync(checkout); mkdirSync(join(checkout, '.git'));
  linkSync(f.c.hostJar, join(checkout, 'tool.jar'));
  blocked(f);
});

it.each(['jdk/lib/modules', security, signer, platform])(
  'refuses empty %s even with a matching pin', name => {
    const f = fixture();
    writeFileSync(f.path(name), ''); f.files[name][0] = ''; f.c.toolDigest = pin(f.files);
    blocked(f);
  });

it.each(['jdk/lib/modules', security, vm, native])(
  'requires runtime file %s even if its omission was pinned', name => {
    const f = fixture();
    rmSync(f.path(name)); delete f.files[name]; f.c.toolDigest = pin(f.files);
    blocked(f);
  });
