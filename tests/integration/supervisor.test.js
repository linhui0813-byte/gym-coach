import { it, expect, afterEach } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { digest } from '../../android/delivery/release.mjs';
import * as service from '../../android/delivery/controller.mjs';

const roots=[];
afterEach(()=>roots.splice(0).forEach(d=>rmSync(d,{recursive:true,force:true})));
const seal=(data,key)=>({data,signature:sign(null,Buffer.from(JSON.stringify(data)),key.privateKey).toString('base64')});
const oid=n=>String(n).repeat(40);
function fixture(mode='manual') {
  const journal=mkdtempSync(join(tmpdir(),'gc-supervisor-')); roots.push(journal);
  const file=join(journal,'ledger.json');
  const [authority,reviewer,host,device]=Array.from({length:4},()=>generateKeyPairSync('ed25519'));
  const issued=Date.now()-1000, policy='release-1', repoId=1341805669;
  const common={repoId,policy,issued,expires:issued+60000};
  const c={repoId,policy,journal,enabled:true,isolated:true,activated:issued-10,workflow:471302786,
    authority:authority.publicKey,reviewer:reviewer.publicKey,host:host.publicKey,device:device.publicKey};
  const items=[{id:'GC99',branch:'factory/GC99-app',head:oid(3)}];
  const a={...common,kind:'gym-coach/selection/v1',mode,base:oid(1),before:oid(2),items,
    nonce:'a'.repeat(64),scope:'app',authority:'approved',holds:false};
  const hash=x=>digest(JSON.stringify(x));
  const review={...common,kind:'gym-coach/review/v1',selection:hash(a),verdict:'pass'};
  const selection=()=>({selection:seal(a,authority),review:seal(review,reviewer)});
  const b={...common,kind:'gym-coach/app-ship/v1',issued:issued+500,mode,status:'completed',
    authority:'approved',review:'independent-pass',checks:'passed',publisher:'exclusive-v2',legacyPublisher:false,
    lease:'lease-1',code:12,base:a.base,before:a.before,done:oid(5),sha:oid(4),items:[{...items[0],merge:oid(4)}],
    selection:hash(a),run:10,attempt:1};
  const refs={main:a.base,factory_board:a.before,[items[0].branch]:items[0].head};
  const live={exclusive:true,appWriter:'protected-v2',legacyCanPublish:false,permissions:true,holds:false,
    selection:hash(a),policy,base:a.base,before:a.before,protectedRefs:true,isolated:true,highWater:11};
  const remote={route(){},protectedRefs:()=>true,head:name=>refs[name]};
  const platform={fence:()=>live};
  const initial={schema:1,repoId,policy,highWater:11,completed:[],pending:null};
  writeFileSync(file,JSON.stringify(initial),{mode:0o600});
  const open=()=>service.supervisor?.(c,platform,remote);
  const start=()=>open()?.begin(selection()) ?? 'unavailable';
  const done=()=>{
    Object.assign(live,{sha:b.sha,done:b.done,lease:b.lease,nextCode:b.code,highWater:12});
    refs.main=b.sha; refs.factory_board=b.done;
  };
  const finish=()=>open()?.finish(seal(b,host));
  return {a,b,c,review,live,refs,remote,platform,initial,file,selection,start,done,finish,open,
    state:()=>JSON.parse(readFileSync(file)),host,authority,reviewer};
}
for(const mode of ['manual','scheduled']) it(`persists the ${mode} selection before either push; a restart cannot replace it`,()=>{
  const f=fixture(mode); expect(f.start()).toBe(f.b.selection);
  expect(f.state().pending.selection).toBe(f.b.selection); expect(f.start()).toBe(f.b.selection);
  f.a.mode=mode==='manual'?'scheduled':'manual';
  f.live.selection=f.review.selection=digest(JSON.stringify(f.a));
  expect(f.start).toThrow(); expect(f.state().pending.selection).toBe(f.b.selection);
});
it('a signed receipt or Done record without the protected pre-Ship record is insufficient',()=>{
  const f=fixture(); f.done(); expect(f.finish).toThrow(/selection/); expect(f.state()).toEqual(f.initial);
  expect(f.start).toThrow();
});
it('does not accept a completion from a different batch even with a valid host signature',()=>{
  for(const patch of [{items:[]},{mode:'scheduled'},{before:oid(8)},{base:oid(8)},{selection:'b'.repeat(64)},
    {code:13},{attempt:0},{status:'pushed'},{issued:Date.now()-5000}, {items:[{id:'GC98',branch:'factory/GC98-app',head:oid(3),merge:oid(4)}]}]) {
    const f=fixture(); f.start(); f.done(); Object.assign(f.b,patch); expect(f.finish).toThrow();
    expect(f.state().highWater).toBe(11);
  }
});
it('blocks an unprotected writer or stale checkout before recording an intent',()=>{
  for(const patch of [{legacyCanPublish:true},{exclusive:false},{holds:true},{appWriter:'legacy'},{permissions:null},
    {protectedRefs:false},{isolated:false},{policy:'old'},{selection:undefined},{highWater:13}]) {
    const f=fixture(); Object.assign(f.live,patch); expect(f.start).toThrow(); expect(f.state()).toEqual(f.initial);
  }
  const f=fixture(); f.remote.protectedRefs=()=>false; expect(f.start).toThrow();
  f.remote.protectedRefs=()=>true; f.refs['factory/GC99-app']=oid(7); expect(f.start).toThrow();
});
it('requires distinct authorities, fresh evidence since commissioning and exact independent approval',()=>{
  for(const change of [f=>{f.c.reviewer=f.c.host;}, f=>{f.c.activated=Date.now();}, f=>{f.review.verdict='fix';},
    f=>{f.review.selection='c'.repeat(64);}, f=>{f.c.enabled=false;}, f=>{f.c.workflow=1;},
    f=>{f.a.scope='catalog';},f=>{f.a.scope='tooling';},f=>{f.a.holds=true;},f=>{f.a.expires=Date.now()-1;}]) {
    const f=fixture(); change(f); expect(f.start).toThrow(); expect(f.state()).toEqual(f.initial);
  }
  const f=fixture(), ticket=f.selection(); ticket.selection.data.nonce='d'.repeat(64);
  expect(()=>f.open().begin(ticket)).toThrow(/unauthenticated/);
  expect(()=>f.open().begin({...f.selection(),review:seal(f.review,f.authority)})).toThrow(/unauthenticated/);
});
it('never bootstraps from empty storage or steals a busy reservation across modes',()=>{
  const f=fixture(); mkdirSync(join(f.c.journal,'supervising')); expect(f.start).toThrow(/EEXIST/);
  expect(f.state()).toEqual(f.initial);
  const g=fixture(); rmSync(g.file); expect(g.start).toThrow();
  const h=fixture(); writeFileSync(h.file,'{}'); expect(h.start).toThrow();
});

it('preserves the original high-water mark across missing CI and an independently revoked fence',()=>{
  const f=fixture(); f.start(); f.done(); f.remote.fetch=()=>{};
  f.remote.evidence=()=>{throw Error('CI unavailable');};
  f.live.legacyCanPublish=true; expect(f.finish).toThrow(/authority/);
  expect(f.state().pending.selection).toBe(f.b.selection); expect(f.state().highWater).toBe(11);
  f.live.legacyCanPublish=false; f.live.highWater=13; expect(f.finish).toThrow(/authority/);
  f.live.highWater=12; f.live.lease='other'; expect(f.finish).toThrow(/authority/);
});

it('cannot replay an old completed selection under a new code or pre-authorize malformed refs',()=>{
  const f=fixture(); const entry={selection:f.b.selection,sha:f.b.sha,done:f.b.done,code:11};
  writeFileSync(f.file,JSON.stringify({...f.initial,completed:[entry]})); expect(f.start).toThrow();
  for(const change of [{id:'GC1'},{branch:'factory/GC99-bad..ref'},{head:'a'.repeat(12)}]) {
    const g=fixture(); Object.assign(g.a.items[0],change);
    g.refs[g.a.items[0].branch]=g.a.items[0].head;
    g.review.selection=g.live.selection=digest(JSON.stringify(g.a)); expect(g.start).toThrow();
  }
});

it('consumes a single signed event from the private transport and returns an ACK only after persistence',()=>{
  const f=fixture(); const event={type:'before-app-ship',ticket:f.selection()};
  const op=data=>f.open().consume(Buffer.from(JSON.stringify(data)));
  expect(op(event)).toEqual({status:'captured',selection:f.b.selection});
  expect(f.state().pending.selection).toBe(f.b.selection);
  expect(op(event)).toEqual({status:'captured',selection:f.b.selection});
  expect(()=>op({type:'push',ticket:f.selection()})).toThrow();
  expect(()=>op({...event,remote:{}})).toThrow();
  expect(()=>op({type:'app-ship-completed',envelope:seal(f.b,f.authority)})).toThrow(/unauthenticated/);
  expect(()=>f.open().consume(Buffer.alloc(262145))).toThrow();
});

it('does not let a newly signed host receipt turn an expired selection into a fresh Ship',()=>{
  const f=fixture(); f.a.expires=Date.now()+5000;
  f.review.selection=f.live.selection=f.b.selection=digest(JSON.stringify(f.a));
  f.start(); f.done(); f.b.completedAt=f.a.expires;
  expect(f.finish).toThrow(/completion time/);
});

it('the protected Ship adapter withholds its completion until its captured app pass, matching Done, tests and push CI are confirmed',()=>{
  const f=fixture(); const sent=[];
  const snapshot={...f.b,completedAt:Date.now(),appPass:true,mainPushed:true,boardPushed:true,testsPassed:true};
  const ack={status:'captured',selection:f.b.selection};
  const observer={request:()=>f.selection(),inspect:()=>snapshot,
    send:raw=>{sent.push(JSON.parse(raw));return sent.length===1?ack:{status:'verified'};},
    allocate:()=>({code:12,lease:'lease-1'}),attest:data=>seal(data,f.host)};
  const source={route(){},discover:()=>({run:10,attempt:1})};
  const driver=service.shipAdapter?.(f.c,observer,source);
  expect(driver?.before()).toEqual(ack);
  expect(sent[0]).toEqual({type:'before-app-ship',ticket:f.selection()});
  for(const field of ['appPass','mainPushed','boardPushed','testsPassed']) {
    snapshot[field]=false; expect(()=>driver.after(ack.selection)).toThrow();snapshot[field]=true;
  }
  expect(()=>driver.after('9'.repeat(64))).toThrow();
  source.discover=()=>{throw Error('no current CI');};
  expect(()=>driver.after(ack.selection)).toThrow('no current CI');expect(sent).toHaveLength(1);
  source.discover=()=>({run:10,attempt:1});
  expect(driver.after(ack.selection)).toEqual({status:'verified'});
  expect(sent[1].type).toBe('app-ship-completed');
  expect(sent[1].envelope.data).toMatchObject({selection:f.b.selection,kind:f.b.kind,sha:f.b.sha,done:f.b.done,
    base:f.a.base,mode:'manual',run:10,attempt:1,code:12,lease:'lease-1',checks:'passed',items:f.b.items});
});

it('a fresh completion cannot omit the actual Ship time, change approval or pass an expired review',()=>{
  const f=fixture(); f.review.expires=Date.now()+5000;
  f.start(); f.done(); f.b.issued=Date.now();
  expect(f.finish).toThrow(/completion time/);
  f.b.completedAt=f.review.expires; expect(f.finish).toThrow(/completion time/);
  f.b.completedAt=Date.now(); f.b.issued=Date.now(); f.b.items[0].head=oid(6);
  expect(f.finish).toThrow(/different selection/);
});

it('admits only identical completed receipts as duplicates, never a mismatched batch or mode',()=>{
  const f=fixture(); f.start(); f.done();
  const {selection,sha,done,code}=f.b;
  writeFileSync(f.file,JSON.stringify({...f.initial,highWater:12,completed:[{selection,sha,done,code}]}));
  f.b.mode='scheduled'; f.b.items[0].head=oid(8);
  expect(f.finish).toThrow();
});
