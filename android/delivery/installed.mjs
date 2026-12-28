// Inputs are immutable operator installs. Never run a tool to identify or approve it.
import { createHash } from 'node:crypto';
import { accessSync, closeSync, constants as fs, fchmodSync, fstatSync, lstatSync, mkdirSync,
  mkdtempSync, openSync, readdirSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';

const build = 'sdk/build-tools/35.0.0';
const commands = new Set(['jdk/bin/java', 'jdk/bin/javac', 'jdk/bin/jar',
  ...['aapt2', 'd8', 'apksigner', 'zipalign'].map(name => `${build}/${name}`)]);
const required = [...commands, 'jdk/release', 'sdk/platforms/android-35/android.jar',
  `${build}/core-lambda-stubs.jar`, `${build}/lib/apksigner.jar`, `${build}/lib/d8.jar`];

function check(ok) {
  if (!ok) throw Error('invalid installed toolchain');
}

function present(path) {
  try { lstatSync(path); return true; }
  catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}

function directory(dir, checked) {
  if (checked.has(dir)) return;
  const parent = dirname(dir);
  if (parent !== dir) directory(parent, checked);
  // Even a dangling link or unreadable worktree file is a marker.
  check(lstatSync(dir).isDirectory() && !present(join(dir, '.git')));
  checked.add(dir);
}

function root(dir, checked) {
  check(typeof dir === 'string' && isAbsolute(dir) && !dir.includes(delimiter) && realpathSync.native(dir) === dir);
  directory(dir, checked);
}

function locate(roots, name) {
  const [kind, ...parts] = name.split('/');
  return join(roots[kind], ...parts);
}

function inventory(roots) {
  const checked = new Set(), names = [...required];
  root(roots.jdk, checked);
  root(roots.sdk, checked);
  for (const name of required) directory(dirname(locate(roots, name)), checked);
  function tree(name) {
    const dir = locate(roots, name);
    directory(dir, checked);
    for (const entry of readdirSync(dir, {withFileTypes:true})) {
      check(!entry.name.includes('\uFFFD'));
      const child = `${name}/${entry.name}`;
      if (entry.isDirectory()) tree(child);
      else names.push(child);
    }
  }
  tree('jdk/conf');
  tree('jdk/lib');
  // Native dependencies shipped alongside aapt2 and zipalign, not other SDK packages.
  const native = `${build}/lib64`;
  tree(native);
  // The protected publisher is macOS, not the hosted Linux CI runner.
  for (const file of ['jdk/lib/modules', 'jdk/conf/security/java.security',
    'jdk/lib/server/libjvm.dylib', `${native}/libc++.dylib`]) check(names.includes(file));
  return names.sort();
}

function measure(source, target, name, buffer) {
  const before = lstatSync(source);
  check(before.isFile() && before.nlink === 1);
  const input = openSync(source, fs.O_RDONLY | fs.O_NOFOLLOW | fs.O_NONBLOCK);
  let fd = input;
  try {
    const file = fstatSync(input);
    check(file.isFile() && file.size > 0 && file.nlink === 1 && file.dev === before.dev && file.ino === before.ino);
    if (commands.has(name)) {
      check(file.mode & 0o100);
      accessSync(source, fs.X_OK);
    }
    if (target) {
      mkdirSync(dirname(target), {recursive:true, mode:0o700});
      fd = openSync(target, fs.O_RDWR | fs.O_CREAT | fs.O_EXCL | fs.O_NOFOLLOW, 0o600);
      for (let n; (n = readSync(input, buffer)); ) writeFileSync(fd, buffer.subarray(0, n));
      fchmodSync(fd, 0o400 | (file.mode & 0o111));
    }
    // On the release path hash the actual private copy, without reopening either path.
    const hash = createHash('sha256');
    let offset = 0;
    for (let n; (n = readSync(fd, buffer, 0, buffer.length, offset)); offset += n) {
      hash.update(buffer.subarray(0, n));
    }
    check(offset === file.size);
    return [name, fstatSync(fd).mode & 0o111, hash.digest('hex')];
  } finally {
    try { if (fd !== input) closeSync(fd); } finally { closeSync(input); }
  }
}

function manifest(roots, copy) {
  const buffer = Buffer.allocUnsafe(256 * 1024);
  const rows = inventory(roots).map(name =>
    measure(locate(roots, name), copy && locate(copy, name), name, buffer));
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

// Offline provisioning only. Approval must come through a separate trusted channel.
export function toolDigest({jdk, sdk}) {
  return manifest({jdk, sdk});
}

export function snapshot({jdk, sdk, toolDigest:pin}, work) {
  check(typeof pin === 'string' && /^[0-9a-f]{64}$/.test(pin));
  root(work, new Set());
  const dir = mkdtempSync(join(work, 'tools-'));
  try {
    const copy = {jdk:join(dir, 'jdk'), sdk:join(dir, 'sdk')};
    check(manifest({jdk, sdk}, copy) === pin);
    return copy;
  } catch (e) {
    rmSync(dir, {recursive:true, force:true});
    throw e;
  }
}
