import { exercise } from './bridge-smoke.mjs';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, appendFileSync, renameSync, existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { publish, digest } from './release.mjs';
import { snapshot } from './installed.mjs';
import { stage, verifyPair } from './package.mjs';
const [root,sha,symlinkSha,hostDigest,toolDigest] = process.argv.slice(2);
assert.deepEqual(readdirSync('.').sort(),[
  'bridge-smoke.mjs','ci.mjs','controller.mjs','host.jar','installed.mjs','package.mjs',
  'policy.mjs','rehearse.mjs','release.mjs','reservation.mjs','ship-ci.yml.in']);
const hostJar=join(root,'install/host.jar');
const mirror=join(root,'mirror'), history=join(root,'history');
const b={sha,code:9,items:[{id:'GC99'}],done:'a'.repeat(40)};
const apk='Gym-Coach-9.apk', name='android-v0.0.9';
const keys={GC_KEYSTORE:join(root,'test.p12'),GC_STORE_PASS_FILE:join(root,'password')};
assert.equal(process.env.GC_KEYSTORE,keys.GC_KEYSTORE);
assert.equal(process.env.GC_STORE_PASS_FILE,keys.GC_STORE_PASS_FILE);
delete process.env.GC_KEYSTORE;
delete process.env.GC_STORE_PASS_FILE;
const config={history,mirror,hostJar,hostDigest,toolDigest,cert:join(root,'test.der'),fingerprint:process.env.GC_SIGNER_SHA256,
  baseline:sha,jdk:process.env.JAVA_HOME,sdk:process.env.ANDROID_HOME,scratch:root,
  seed:digest(readFileSync(join(history,'8/resources.txt'))),
  library:digest(execFileSync('unzip',['-p',join(history,'8/Gym-Coach-8.apk'),'assets/library.json']))};
const trialHistory=join(root,'bridge-history');
cpSync(history,trialHistory,{recursive:true});
exercise({...config,history:trialHistory},root,sha,keys);
let requests=0;
const signingFiles=()=>{requests++;return keys;};
const prepare=()=>stage(b,config,signingFiles,()=>{});
const verify=()=>verifyPair(b,config);

const approved=readFileSync(hostJar);
const link=join(root,'link.jar'), local=join(root,'checkout/tools/host.jar'), changed=join(root,'changed.jar');
const alias=join(root,'alias');
symlinkSync(join(root,'install'),alias);
symlinkSync(hostJar,link);
mkdirSync(join(root,'checkout/tools'),{recursive:true});
writeFileSync(join(root,'checkout/.git'),'gitdir: '+mirror+'\n');
writeFileSync(local,approved);
writeFileSync(changed,approved);
appendFileSync(changed,'tampered');
for(const invalid of [{hostJar:undefined},{hostJar:'host.jar'},{hostJar:join(root,'absent.jar')},
  {hostDigest:undefined},{hostJar:root},{hostJar:link},{hostJar:join(alias,'host.jar')},
  {hostJar:local},{hostJar:changed}]) {
  const c={...config,...invalid};
  assert.throws(()=>stage(b,c,signingFiles,()=>{}),/host tool/i);
  assert.throws(()=>verifyPair(b,c),/host tool/i);
}
const aliasSdk=join(root,'alias-sdk');
symlinkSync(config.sdk,aliasSdk);
for (const change of [{toolDigest:undefined},{toolDigest:'0'.repeat(64)},{sdk:aliasSdk}]) {
  const invalid={...config,...change};
  assert.throws(()=>stage(b,invalid,signingFiles,()=>{}),/installed toolchain/i);
  assert.throws(()=>verifyPair(b,invalid),/installed toolchain/i);
}
assert.throws(()=>stage({...b,sha:symlinkSha},config,signingFiles,()=>{}),/unexpected Android input/);
assert.equal(requests,0);
assert.equal(existsSync(join(history,'9')),false);

// A swap after the initial history check must not change the code run with keys.
// Replace only our throwaway copy, never the machine's JDK or SDK.
const disposable={...config,...snapshot(config,root)};
const swap=()=>{
  writeFileSync(hostJar,'replaced');
  for (const name of [join(disposable.jdk,'bin/java'),join(disposable.sdk,'build-tools/35.0.0/apksigner')]) {
    if (existsSync(name+'.original')) continue;
    renameSync(name,name+'.original');
    writeFileSync(name,'#!/bin/sh\nexit 73\n',{mode:0o700,flag:'wx'});
  }
};
assert.equal(stage(b,disposable,signingFiles,swap),true);
assert.throws(verify,/host tool/i); // A fresh invocation must recheck the install.
writeFileSync(hostJar,approved);
assert.throws(()=>verifyPair(b,disposable),/installed toolchain/i);
const pair=verify();
assert.deepEqual(Object.keys(pair).sort(),[apk,'update-v2.txt']);
assert.throws(()=>verifyPair(b,{...config,fingerprint:'0'.repeat(64)}));
assert.throws(()=>verifyPair({...b,sha:'b'.repeat(40)},config));
assert.equal(prepare(),true); // interrupted after staging
const remote={latest:'android-v0.0.8',tags:{'android-v0.0.8':'c'.repeat(40)},releases:[]};
const bytes={}, state=join(root,'journal'); mkdirSync(state);
const port={inspect:()=>remote,guard(){},stage:prepare,verify,device:hash=>hash===digest(pair[apk]),
  create:body=>remote.releases.push({body,id:1,name,tag_name:name,target_commitish:sha,draft:true,prerelease:false,assets:[]}),
  upload(id,n,data){bytes[n]=Buffer.from(data); remote.releases[0].assets.push({name:n,id:Object.keys(bytes).length,state:'uploaded',size:data.length});},
  download:a=>bytes[a.name],promote(){remote.latest=name;remote.tags[name]=sha;remote.releases[0].draft=false;},publicBytes:n=>bytes[n]};
assert.equal(publish(state,b,port),'verified');assert.equal(publish(state,b,port),'duplicate');
assert.equal(requests,1);assert.equal(remote.releases.length,1);assert.deepEqual(bytes,pair);
appendFileSync(join(history,'9',apk),'bad');assert.throws(verify);
console.log('Rehearsal passed: pinned external host and toolchain, post-check swaps isolated, tampering and Git symlinks rejected, exact Git tree, real signed v2 pair, wrong identity/SHA/corrupt APK rejected, one fake promotion');
