// Run only from an independently approved, immutable installation. Inputs are data.
import { createHash, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const positive = n => Number.isSafeInteger(n) && n > 0;
const oid = s => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);
export function need(ok, why) { if (!ok) throw Error(why); }
export function receipt({ data, signature }, key, policy, now) {
  need(key?.asymmetricKeyType === 'ed25519' && key.type === 'public' &&
    verify(null, Buffer.from(JSON.stringify(data)), key, Buffer.from(signature, 'base64')), 'unauthenticated evidence');
  need(policy.policy && data.policy === policy.policy && positive(data.issued) && positive(data.expires) &&
    data.issued <= now && now < data.expires && data.expires - data.issued <= 3600000, 'expired or wrong policy');
  return data;
}
export function authorize(envelope, policy, now=Date.now()) {
  const b = receipt(envelope, policy.host, policy, now);
  need(b.kind === 'gym-coach/app-ship/v1' && b.repoId === 1341805669 && b.repoId === policy.repoId &&
    ['manual','scheduled'].includes(b.mode) && b.status === 'completed' && b.authority === 'approved' &&
    b.review === 'independent-pass' && b.checks === 'passed' && b.publisher === 'exclusive-v2' &&
    b.legacyPublisher === false && typeof b.lease === 'string' && b.lease.length > 0 &&
    [b.sha,b.base,b.before,b.done].every(oid) && positive(b.run) && positive(b.attempt) &&
    positive(b.code) && b.code > 8 && b.code <= 2100000000 && Array.isArray(b.items) && b.items.length &&
    b.items.at(-1).merge === b.sha, 'not an authorized app completion');
  return b;
}
export function verifyDevice(envelope, policy, b, apk, now=Date.now()) {
  const d = receipt(envelope, policy.device, policy, now);
  need(!policy.host.equals(policy.device) && d.kind === 'gym-coach/device/v1' && d.sha === b.sha &&
    d.done === b.done && d.code === b.code && d.apk === apk && d.issued >= b.issued &&
    d.checks === 'passed' && /^[a-f0-9]{64}$/.test(d.report), 'missing device evidence');
  return true;
}

// A durable intent precedes each non-idempotent operation. Assume one fenced writer;
// never delete a lock on timeout, attach to someone else's draft, or overwrite an asset.
export function publish(dir, b, port) {
  const lock = join(dir,'publishing');
  mkdirSync(lock, {mode:0o700});
  try { return locked(dir,b,port); } finally { rmdirSync(lock); }
}
function locked(dir, b, p) {
  const { sha, done, code, items } = b;
  need(oid(sha) && positive(code), 'bad batch');
  const tag = `android-v0.0.${code}`, prior = `android-v0.0.${code-1}`;
  const apk = `Gym-Coach-${code}.apk`, names = [apk,'update-v2.txt'];
  const file = join(dir,sha+'.json');
  const binding = digest(JSON.stringify({sha,done,code,items}));
  const state = existsSync(file) ? JSON.parse(readFileSync(file)) : {binding};
  need(state.binding === binding,'same main, different approval or code');
  if (state.complete) return 'duplicate';
  function save(fields) {
    Object.assign(state,fields);
    writeFileSync(file+'.new', JSON.stringify(state), {flag:'wx',mode:0o600,flush:true});
    renameSync(file+'.new',file);
  }
  function inspect() {
    p.guard();
    const {tags, latest, releases} = p.inspect();
    const found = releases.filter(r=>r.tag_name===tag);
    need(found.length <= 1 && oid(tags[prior]), 'unknown predecessor or duplicate release');
    const r = found[0];
    for (const name of [...Object.keys(tags),...releases.map(r=>r.tag_name)]) {
      if (!name.startsWith('android-v')) continue;
      const match = /^android-v0\.0\.([1-9]\d*)$/.exec(name);
      need(match && Number(match[1]) <= code, 'higher or ambiguous version');
    }
    need(!releases.some(x=>x.tag_name!==tag && x.target_commitish===sha), 'SHA already released');
    if (r) {
      need(state.intent && positive(r.id) && r.body===state.intent && r.name===tag &&
        r.target_commitish===sha && r.prerelease===false, 'foreign release');
    }
    if (Object.hasOwn(state,'promoting')) {
      // The request may have reached GitHub. Even the original draft is now ambiguous.
      need(state.promoting===true && state.staged===true && r?.draft===false && r.id===state.id &&
        latest===tag && Object.hasOwn(tags,tag) && tags[tag]===sha, 'promotion not confirmed');
    } else {
      need(!r || r.draft===true,'unexpected public release');
      need(latest===prior && !Object.hasOwn(tags,tag),'tag conflict or stale Latest');
      if (state.id) need(r?.id===state.id,'draft disappeared or changed');
      else if (r) save({id:r.id});
    }
    return r;
  }
  let r = inspect();
  if (!state.staged) {
    // A staged-but-unacknowledged code needs exact history reconciliation, never a second increment.
    if (!state.reserved) save({reserved:true});
    p.stage();
    save({staged:true});
  }
  const files = p.verify();
  need(Object.keys(files).length===2 && names.every(n=>Buffer.isBuffer(files[n]) && files[n].length),'not a v2 pair');
  const hashes = names.map(n=>digest(files[n]));
  const intent = `Factory ${items.map(i=>i.id).join(', ')} at ${sha}\n\n${binding}\n${hashes.join('\n')}`;
  need(!state.intent || state.intent===intent,'staged bytes changed');
  function check() {
    need(p.device(hashes[0])===true,'device verification required');
    return inspect();
  }
  if (!r) {
    need(!check(),'unexpected existing draft');
    if (!state.intent) save({intent});
    p.guard();
    need(p.device(hashes[0])===true,'expired device evidence');
    p.create(intent);
    r = check();
    need(r?.draft,'no draft');
  }
  function compare(release, required) {
    const seen = new Set();
    for (const a of release.assets) {
      need(positive(a.id) && a.state==='uploaded' && names.includes(a.name) && !seen.has(a.name) &&
        a.size===files[a.name].length && files[a.name].equals(p.download(a)), 'incorrect remote asset');
      seen.add(a.name);
    }
    if (required) need(seen.size===2,'incomplete release');
    return seen;
  }
  if (r.draft) {
    for (const name of names) {
      r = check();
      need(r.draft,'concurrent promotion');
      if (!compare(r,false).has(name)) {
        p.guard();
        need(p.device(hashes[0])===true,'expired device evidence');
        p.upload(r.id,name,files[name]);
      }
    }
    r = check();
    need(r.draft,'draft changed');
    compare(r,true);
    p.guard();
    need(p.device(hashes[0])===true,'expired device evidence');
    save({promoting:true});
    p.promote(r.id);
  }
  compare(inspect(),true);
  for (const n of names) need(files[n].equals(p.publicBytes(n)), 'client download differs');
  inspect(); // Reconfirm the exact public release after both client reads, including on recovery.
  save({complete:true});
  return 'verified';
}
