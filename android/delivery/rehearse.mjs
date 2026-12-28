import assert from 'node:assert/strict';
import { readFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { publish, digest } from './release.mjs';
const [root,sha] = process.argv.slice(2);
const mirror=join(root,'mirror'), history=join(root,'history');
const b={sha,code:9,items:[{id:'GC99'}],done:'a'.repeat(40)};
const apk='Gym-Coach-9.apk', name='android-v0.0.9';
const keys={GC_KEYSTORE:join(root,'test.p12'),GC_STORE_PASS_FILE:join(root,'password')};
assert.equal(process.env.GC_KEYSTORE,keys.GC_KEYSTORE);
const config={history,mirror,cert:join(root,'test.der'),fingerprint:process.env.GC_SIGNER_SHA256,
  baseline:sha,jdk:process.env.JAVA_HOME,sdk:process.env.ANDROID_HOME,scratch:root,
  seed:digest(readFileSync(join(history,'8/resources.txt'))),
  library:digest(execFileSync('unzip',['-p',join(history,'8/Gym-Coach-8.apk'),'assets/library.json']))};
const api=existsSync('android/delivery/package.mjs')? await import('./package.mjs'):null;
const prepare=()=>api?.stage(b,config,()=>keys,()=>{}) ?? false;
assert.equal(prepare(), true);
const verify=()=>api.verifyPair(b,config);
const pair=verify();
assert.deepEqual(Object.keys(pair).sort(),[apk,'update-v2.txt']);
assert.throws(()=>api.verifyPair(b,{...config,fingerprint:'0'.repeat(64)}));
assert.throws(()=>api.verifyPair({...b,sha:'b'.repeat(40)},config));
assert.equal(prepare(),true); // interrupted after staging
const remote={latest:'android-v0.0.8',tags:{'android-v0.0.8':'c'.repeat(40)},releases:[]};
const bytes={}, state=join(root,'journal'); mkdirSync(state);
const port={inspect:()=>remote,guard(){},stage:prepare,verify,device:hash=>hash===digest(pair[apk]),
  create:body=>remote.releases.push({body,id:1,name,tag_name:name,target_commitish:sha,draft:true,prerelease:false,assets:[]}),
  upload(id,n,data){bytes[n]=Buffer.from(data); remote.releases[0].assets.push({name:n,id:Object.keys(bytes).length,state:'uploaded',size:data.length});},
  download:a=>bytes[a.name],promote(){remote.latest=name;remote.tags[name]=sha;remote.releases[0].draft=false;},publicBytes:n=>bytes[n]};
assert.equal(publish(state,b,port),'verified');assert.equal(publish(state,b,port),'duplicate');
assert.equal(remote.releases.length,1);assert.deepEqual(bytes,pair);
appendFileSync(join(history,'9',apk),'bad');assert.throws(verify);
console.log('Rehearsal passed: exact Git tree, real signed v2 pair, wrong identity/SHA/corrupt APK rejected, one fake promotion');
