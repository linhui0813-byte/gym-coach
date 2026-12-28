import {strict as assert} from 'node:assert';
import {generateKeyPairSync, sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {supervisor,shipAdapter} from './controller.mjs';
import {digest} from './release.mjs';

// Process-local fixtures, independent of the installed credentials and real network.
export function exercise(config,root,base,keys) {
  const git=(args,input)=>execFileSync('/usr/bin/git',['--git-dir='+config.mirror,...args],{input,encoding:'utf8',
    env:{PATH:'/usr/bin:/bin',GIT_AUTHOR_NAME:'Test',GIT_COMMITTER_NAME:'Test',GIT_AUTHOR_EMAIL:'test@example.invalid',
      GIT_COMMITTER_EMAIL:'test@example.invalid',GIT_INDEX_FILE:join(root,'bridge-index'),GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'}}).trim();
  const ref=(n,v)=>git(['update-ref','refs/remotes/origin/'+n,v]);
  function commit(parents,files,msg='Fixture') {
    git(['read-tree',parents[0]??'--empty']);
    for (const [path,data] of Object.entries(files)) {
      if (data===null) git(['update-index','-z','--index-info'],`0 ${'0'.repeat(40)}\t${path}\0`);
      else git(['update-index','--add','--cacheinfo','100644',git(['hash-object','-w','--stdin'],data),path]);
    }
    return git(['commit-tree',git(['write-tree']),...parents.flatMap(p=>['-p',p]),'-m',msg]);
  }
  const id='GC99',branch='factory/GC99-example', subject='[CF-Pages-Skip] Merge GC99: Fixture';
  const changes={'android/src/Example.java':'final class Example {}\n'};
  const head=commit([base],changes); const sha=commit([base,head],changes,subject);
  const ready=`---\nbranch: ${branch}\nround: 1\n---\n# Example\n\n## factory · review · 2026-12-28 09:00\nhead: ${head}\nverdict: pass\n`;
  const path='.factory/ready/GC99-example.md';
  const before=commit([],{[path]:ready});
  const done=commit([before],{[path]:null,[path.replace('/ready/','/done/')]:ready+`\n## factory · 2026-12-28 10:00\nMerged ${sha}.\n`});
  ref('main',base);ref('factory_board',before);ref(branch,head);
  const journal=join(root,'bridge-journal');mkdirSync(journal);
  const policy='exercise',repoId=1341805669;
  const [authority,reviewer,host,device]=Array.from({length:4},()=>generateKeyPairSync('ed25519'));
  const seal=(data,role)=>({data,signature:sign(null,Buffer.from(JSON.stringify(data)),role.privateKey).toString('base64')});
  const c={...config,enabled:true,isolated:true,journal,policy,repoId,workflow:471302786,
    workflowDigest:digest(readFileSync('ship-ci.yml.in')),activated:Date.now()-10000,authority:authority.publicKey,
    reviewer:reviewer.publicKey,host:host.publicKey,device:device.publicKey};
  const ledger=join(journal,'ledger.json');
  writeFileSync(ledger,JSON.stringify({schema:1,policy,repoId,highWater:8,completed:[],pending:null}),{mode:0o600});
  const times={issued:Date.now(),expires:Date.now()+600000,repoId,policy};
  const a={...times,kind:'gym-coach/selection/v1',nonce:'8'.repeat(64),scope:'app',mode:'scheduled',authority:'approved',
    holds:false,base,before,items:[{id,branch,head}]};
  const selection=digest(JSON.stringify(a));
  const approvals={selection:seal(a,authority),review:seal({...times,kind:'gym-coach/review/v1',selection,verdict:'pass'},reviewer)};
  const proof={exclusive:true,protectedRefs:true,isolated:true,policy,selection,base,before,permissions:true,
    appWriter:'protected-v2',legacyCanPublish:false,holds:false,highWater:8};
  const tag='android-v0.0.9',apk='Gym-Coach-9.apk',previous='android-v0.0.8';
  const feed={latest:previous,tags:{[previous]:base},releases:[]};
  const refs={main:base,factory_board:before,[branch]:head}, bytes={};
  let signs=0,promotions=0,closed=0,backups=0,ci=false,devicePassed=false;
  const run=5100,attempt=1;
  const remote={route(){},fetch(){},protectedRefs:()=>true,head:n=>refs[n],
    evidence(b){assert.equal(b.sha,sha);assert.equal(b.run,run);assert.equal(b.attempt,attempt);if(!ci)throw Error('waiting for CI');return true;},
    inspect:()=>structuredClone(feed),download:asset=>bytes[asset.name],publicBytes:(t,n)=>bytes[n],
    create(t,target,body){assert.equal(target,sha); assert.equal(t,tag);
      feed.releases.push({id:7,name:t,tag_name:t,body,target_commitish:target,draft:true,prerelease:false,assets:[]});},
    upload(id,name,data){bytes[name]=Buffer.from(data);feed.releases[0].assets.push({id:Object.keys(bytes).length,name,state:'uploaded',size:data.length});},
    promote(){++promotions;feed.latest=tag;feed.tags[tag]=sha;feed.releases[0].draft=false;throw Error('lost reply');}};
  let finish;
  const platform={fence:()=>proof,signingFiles(){assert.throws(finish,/EEXIST/);++signs;return keys;},
    closeSigning(){++closed;return true;},backup(b){assert.equal(b.code,9); ++backups; return true;},
    deviceReceipt(hash){if(!devicePassed)throw Error('waiting for phone');return seal({...times,issued:Date.now(),
      kind:'gym-coach/device/v1',sha,done,code:9,apk:hash,checks:'passed',report:'c'.repeat(64)},device);}};
  const open=()=>supervisor(c,platform,remote);
  const observer={request:()=>approvals,send:raw=>open().consume(raw),inspect:()=>b,
    allocate:()=>({code:9,lease:'fixture'}),attest:data=>seal(data,host)};
  const adapter=shipAdapter(c,observer,{route(){},discover:()=>({run,attempt})});
  assert.deepEqual(adapter.before(),{status:'captured',selection});
  ref('main',sha);refs.main=sha;
  const b={...times,completedAt:Date.now(),issued:Date.now(),kind:'gym-coach/app-ship/v1',selection,mode:a.mode,base,before,done,sha,run,attempt,
    lease:'fixture',code:9,items:[{id,head,branch,merge:sha}],publisher:'exclusive-v2',legacyPublisher:false,
    status:'completed',authority:'approved',review:'independent-pass',checks:'passed',
    appPass:true,mainPushed:true,boardPushed:true,testsPassed:true};
  Object.assign(proof,{sha,done,lease:b.lease,nextCode:9,highWater:9});
  finish=()=>adapter.after(selection).status;
  assert.throws(finish,/Ship|board|Done/); assert.equal(signs,0);
  ref('factory_board',done);refs.factory_board=done;
  assert.throws(finish,/waiting for CI/); assert.equal(signs,0);
  ci=true;
  assert.throws(finish,/waiting for phone/);assert.equal(signs,1);assert.equal(closed,1);assert.ok(backups>0);
  assert.equal(feed.releases.length,0);
  devicePassed=true;assert.throws(finish,/lost reply/);
  assert.equal(finish(),'verified');assert.equal(finish(),'duplicate');
  b.mode='manual';assert.throws(finish,/conflicting duplicate/);
  assert.equal(signs,1);assert.equal(promotions,1);assert.equal(feed.releases.length,1);
  assert.deepEqual(Object.keys(bytes).sort(),[apk,'update-v2.txt']);
  for(const n of Object.keys(bytes))assert.deepEqual(bytes[n],readFileSync(join(c.history,'9',n)));
  const end=JSON.parse(readFileSync(ledger));assert.equal(end.highWater,9);assert.equal(end.pending,null);assert.equal(end.completed.length,1);
  console.log('Bridge rehearsal: pre-Ship → main alone blocked → Done → CI wait → one disposable signer → phone hold → one simulated promotion → lost reply → verified → duplicate');
}
