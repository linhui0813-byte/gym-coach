import { expect, it, afterEach } from 'vitest';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const delivery = existsSync('android/delivery/release.mjs') ? await import(/* @vite-ignore */ ('../../android/delivery/'+'release.mjs')) : {};
const dirs = [];
afterEach(() => dirs.splice(0).forEach(d => rmSync(d, {recursive:true, force:true})));
const digest = v => createHash('sha256').update(v).digest('hex');
const sha = 'a'.repeat(40), base = 'b'.repeat(40), previous = 'android-v0.0.11';
const pair = {'Gym-Coach-12.apk':Buffer.from('fixture APK'), 'update-v2.txt':Buffer.from('fixture feed')};
const tag = 'android-v0.0.12';
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'gc-delivery-'));
  dirs.push(dir);
  const b = {sha, base, items:[{id:'GC23'}], code:12};
  const remote = {latest:previous, releases:[], tags:{[previous]:base}};
  let bytes = {}, signed = 0, promoted = 0, onGuard = () => {};
  const port = {
    inspect: () => structuredClone(remote),
    guard: () => onGuard(),
    stage: () => { signed++; return pair; },
    verify: () => pair,
    device: () => true,
    create: body => { remote.releases.push({id:42, tag_name:tag, target_commitish:sha, name:tag, body, draft:true, prerelease:false, assets:[]}); },
    upload(id,name,data) { bytes[name] = Buffer.from(data); remote.releases[0].assets.push({id:10+Object.keys(bytes).length,name,state:'uploaded',size:data.length}); },
    download: asset => bytes[asset.name],
    promote: () => { promoted++; remote.latest=tag; remote.releases[0].draft=false; remote.tags[tag]=sha; },
    publicBytes: name => bytes[name]
  };
  const run = () => delivery.publish?.(dir,b,port) ?? 'not released';
  return {run,remote,port,b,counts:()=>[signed,promoted], mutate:fn=>onGuard=fn};
}

it('publishes once and reconciles after a lost promotion response without signing again', () => {
  const s=setup(), promote=s.port.promote;
  s.port.promote=()=>{ promote(); throw Error('timeout'); };
  expect(() => s.run()).toThrow('timeout');
  expect(s.run()).toBe('verified'); expect(s.run()).toBe('duplicate');
  expect(s.remote.releases).toHaveLength(1);
  expect(s.remote.releases[0].assets.map(a=>a.name).sort()).toEqual(Object.keys(pair));
  expect(s.counts()).toEqual([1,1]);
});

it('serializes two callers and reuses an exact draft after a dropped upload response', () => {
  const s=setup(), upload=s.port.upload;
  s.port.upload=(...args)=>{ expect(()=>s.run()).toThrow(); upload(...args); throw Error('offline'); };
  expect(()=>s.run()).toThrow('offline');
  expect(s.remote.latest).toBe(previous);
  s.port.upload=upload;
  expect(s.run()).toBe('verified'); expect(s.counts()).toEqual([1,1]);
});

it('fails before signing on a conflicting tag, staged code, untrusted batch or previous Latest', () => {
  for(const mutate of [s=>s.remote.tags[tag]=sha,s=>s.remote.latest='wrong',s=>s.remote.tags['android-v0.0.14']=base,
    s=>s.remote.releases.push({tag_name:tag,draft:true}),s=>s.mutate(()=>{throw Error('authority');})]) {
    const s=setup(); mutate(s); expect(()=>s.run()).toThrow(); expect(s.counts()).toEqual([0,0]);
  }
});

it('device evidence, asset integrity and a fresh final check are mandatory', () => {
  for(const mutate of [s=>s.port.device=()=>false,s=>s.port.download=()=>Buffer.from('bad'),
    s=>s.mutate(()=>{if(s.remote.releases[0]?.assets.length===2) throw Error('main moved');})]) {
    const s=setup();mutate(s);expect(()=>s.run()).toThrow();expect(s.remote.latest).toBe(previous);
    expect(s.counts()).toEqual([1,0]);
  }
  const s=setup();s.port.publicBytes=()=>Buffer.from('stale');expect(()=>s.run()).toThrow();expect(s.counts()).toEqual([1,1]);
});

it('requires a pinned, unexpired, exclusive host receipt for manual and scheduled Ship, and separate APK device evidence',()=>{
  const host=generateKeyPairSync('ed25519'), phone=generateKeyPairSync('ed25519');
  const seal=(data,key=host)=>({data,signature:sign(null,Buffer.from(JSON.stringify(data)),key.privateKey).toString('base64')});
  const now=Date.now(), data={kind:'gym-coach/app-ship/v1',mode:'manual',repoId:1341805669,sha,base,done:'c'.repeat(40),
    before:'d'.repeat(40),items:[{id:'GC23',head:'e'.repeat(40),merge:sha,branch:'factory/GC23-ui'}],
    code:12,run:123,attempt:1,issued:now-1000,expires:now+60000,policy:'p1',authority:'approved',status:'completed',
    publisher:'exclusive-v2',legacyPublisher:false,review:'independent-pass',checks:'passed',lease:'l1'};
  const policy={host:host.publicKey,device:phone.publicKey,policy:'p1',repoId:1341805669};
  const check=(d)=>delivery.authorize(seal(d),policy,now);
  expect(check(data)).toEqual(data);expect(check({...data,mode:'scheduled'}).mode).toBe('scheduled');
  for(const field of Object.keys(data)) { const d={...data};delete d[field];expect(()=>check(d),field).toThrow(); }
  for(const change of [{legacyPublisher:true},{status:'pushed'},{expires:now},{mode:'tag'},{policy:'p0'},{items:[]},{code:0}])
    expect(()=>check({...data,...change})).toThrow();
  const forged=seal(data);forged.data={...data,mode:'scheduled'};expect(()=>delivery.authorize(forged,policy,now)).toThrow();
  const device={kind:'gym-coach/device/v1',sha,done:data.done,code:12,apk:digest(pair['Gym-Coach-12.apk']),
    checks:'passed',report:'f'.repeat(64),issued:now-100,expires:now+5000,policy:'p1'};
  const verify=(d,key)=>delivery.verifyDevice(seal(d,key),policy,data,device.apk,now);
  expect(verify(device,phone)).toBe(true);expect(()=>verify(device,host)).toThrow();
  expect(()=>verify({...device,apk:digest('other')},phone)).toThrow();
});

it('fails closed if a protected completion hook, publisher lease or fresh CI is absent',async()=>{
  const api=existsSync('android/delivery/controller.mjs') ? await import(/* @vite-ignore */ ('../../android/delivery/'+'controller.mjs')) : {};
  for (const policy of [{},{enabled:true},{enabled:true,isolated:true,workflow:123}]) {
    expect(()=>api.complete?.(policy,{},{})).toThrow();
  }
});

// Observe failures through the durable journal and the number of irreversible calls,
// not just an exception on the first request.
for (const [fault, change] of [
  ['missing tag', r=>{delete r.tags[tag];}],
  ['moved tag', r=>{r.tags[tag]=base;}],
  ['wrong Latest', r=>{r.latest=previous;}],
  ['draft', r=>{r.latest=previous;delete r.tags[tag];r.releases[0].draft=true;}],
  ['different release', r=>{r.releases[0].id++;}]
]) {
  for (const when of ['at promotion','during the final client read']) {
    it(`does not finish or republish after ${fault} ${when}`,()=>{
      const s=setup(), {promote,publicBytes}=s.port;
      if (when==='at promotion') s.port.promote=()=>{promote();change(s.remote);};
      else s.port.publicBytes=n=>{const buf=publicBytes(n);if(n==='update-v2.txt') change(s.remote);return buf;};
      expect(()=>s.run()).toThrow();
      s.port.promote=promote;
      s.port.publicBytes=publicBytes;
      expect(()=>s.run()).toThrow();
      expect(s.counts()).toEqual([1,1]);
    });
  }
}

it('treats an ambiguous promotion with a visible draft as read-only, even after restart',()=>{
  const s=setup(), {promote}=s.port;
  let attempts=0;
  s.port.promote=()=>{attempts++;throw Error('disconnected');};
  expect(()=>s.run()).toThrow('disconnected');
  s.port.promote=()=>{attempts++;promote();};
  expect(()=>s.run()).toThrow();
  expect(attempts).toBe(1);
  expect(s.counts()).toEqual([1,0]);
});

it('rejects missing or tampered installed publisher tools before launching the toolchain',async()=>{
  const {stage,verifyPair}=await import('../../android/delivery/package.mjs');
  const {writeFileSync,symlinkSync}=await import('node:fs');
  const dir=mkdtempSync(join(tmpdir(),'gc-host-test-'));dirs.push(dir);
  const file=join(dir,'fake.jar'), link=join(dir,'link.jar');
  writeFileSync(file,'modified');symlinkSync(file,link);
  const b={sha,code:12,items:[{id:'GC23'}]};
  let requests=0;
  for (const tools of [{},{hostJar:file,hostDigest:digest('approved')},
    {hostJar:link,hostDigest:digest('modified')}]) {
    const c={history:dir,scratch:dir,jdk:dir,sdk:dir,...tools};
    expect(()=>stage(b,c,()=>{requests++;},()=>{})).toThrow(/host tool/i);
    expect(()=>verifyPair(b,c)).toThrow(/host tool/i);
  }
  expect(requests).toBe(0);
});

it('rechecks the live exclusive fence after a delayed download and before each upload',()=>{
  const s=setup(); const download=s.port.download;
  s.port.download=a=>{const data=download(a);s.mutate(()=>{throw Error('revoked');});return data;};
  expect(s.run).toThrow('revoked');
  expect(s.remote.releases[0].assets).toHaveLength(1);
});
