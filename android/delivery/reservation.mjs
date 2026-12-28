// Installed service only. The protected authority, reviewer, Ship observer and
// phone are distinct principals. No key or capability comes from a request.
import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync,
  realpathSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { authorize, digest, need, receipt } from './release.mjs';

const hash = data => digest(JSON.stringify(data));
const oid = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x) && x !== '0'.repeat(40);
const token = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const code = n => Number.isSafeInteger(n) && n >= 8 && n <= 2100000000;
const pick = ({id,branch,head}) => ({id,branch,head});
const identity = b => ({selection:b.selection,sha:b.sha,done:b.done,code:b.code});

function installed(c) {
  need(c.enabled === true && c.isolated === true && c.workflow === 471302786 &&
    c.repoId === 1341805669 && typeof c.policy === 'string' && c.policy.length &&
    Number.isSafeInteger(c.activated) && c.activated > 0 && c.activated <= Date.now(), 'not activated');
  const keys = [c.authority,c.reviewer,c.host,c.device];
  need(keys.every((k,i)=>k?.type==='public' && k.asymmetricKeyType==='ed25519' &&
    keys.slice(0,i).every(other=>!k.equals(other))), 'independent keys required');
}

function approvals({selection,review},c,at) {
  const a = receipt(selection,c.authority,c,at);
  const r = receipt(review,c.reviewer,c,at);
  need(a.kind==='gym-coach/selection/v1' && a.repoId===c.repoId && a.issued>=c.activated &&
    token(a.nonce) && ['manual','scheduled'].includes(a.mode) && a.scope==='app' &&
    a.authority==='approved' && a.holds===false && oid(a.base) && oid(a.before) &&
    Array.isArray(a.items) && a.items.length, 'invalid selection');
  let last=0;
  for(const item of a.items) {
    const {id,branch,head}=item;
    need(typeof id==='string' && /^GC[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id.slice(2))) &&
      Number(id.slice(2))>last && typeof branch==='string' && branch.startsWith(`factory/${id}-`) &&
      /^factory\/GC\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branch) && oid(head), 'invalid selection item');
    last=Number(id.slice(2));
  }
  need(r.kind==='gym-coach/review/v1' && r.repoId===c.repoId && r.selection===hash(a) &&
    r.verdict==='pass' && r.issued>=c.activated, 'independent review missing');
  return a;
}

// Operator imports the verified high water exactly once. Never infer a starting
// code from public releases, recover a broken ledger or expire a stale mutex.
function locked(c,fn) {
  installed(c);
  const dir=c.journal;
  const privatePath=p=>{const s=lstatSync(p);need(s.uid===process.getuid() && !(s.mode&0o077) &&
    realpathSync.native(p)===p,'unprotected journal');return s;};
  need(privatePath(dir).isDirectory(),'invalid journal');
  const lock=join(dir,'supervising'), file=join(dir,'ledger.json');
  mkdirSync(lock,{mode:0o700});
  try {
    const st=privatePath(file);
    need(st.isFile() && st.nlink===1,'invalid ledger file');
    const s=JSON.parse(readFileSync(file,'utf8'));
    need(s.schema===1 && s.policy===c.policy && s.repoId===c.repoId && code(s.highWater) &&
      Array.isArray(s.completed) && (s.pending===null || token(s.pending.selection)), 'invalid ledger');
    const used=new Set();
    for(const [index,e] of s.completed.entries()) {
      need(token(e.selection) && token(e.binding) && oid(e.sha) && oid(e.done) && code(e.code) &&
        e.code===s.highWater-s.completed.length+index+1,'invalid release sequence');
      for(const id of [e.selection,e.sha,e.done]) {need(!used.has(id),'duplicate allocation');used.add(id);}
    }
    function save() {
      writeFileSync(file+'.new',JSON.stringify(s),{mode:0o600,flag:'wx',flush:true});
      renameSync(file+'.new',file);
      const fd=openSync(dir,'r');
      try { fsyncSync(fd); } finally { closeSync(fd); }
    }
    return fn(s,save,used);
  } finally { rmdirSync(lock); }
}

// fence() is a synchronous query to the independent writer authority. It must
// deny legacy access even when the old scheduled task is enabled. Local locks
// only serialize this installation; they are not that authority.
function fence(c,platform,a,highWater,b) {
  const h=platform.fence(b?.lease,hash(a));
  need(h?.exclusive===true && h.policy===c.policy && h.permissions===true && h.isolated===true &&
    h.protectedRefs===true && h.appWriter==='protected-v2' && h.legacyCanPublish===false &&
    h.holds===false && h.selection===hash(a) && h.base===a.base && h.before===a.before &&
    h.highWater===highWater && (!b || (h.lease===b.lease && h.sha===b.sha && h.done===b.done &&
    h.nextCode===b.code)), 'no current exclusive release authority');
}

export function reservations(c,platform,remote,deliver) {
  return {
    // The transport only supplies a bounded frame, never a method or handler.
    consume(frame) {
      need(Buffer.isBuffer(frame) && frame.length<=262144,'invalid Ship frame');
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(frame);
      const event=JSON.parse(raw);
      need(raw===JSON.stringify(event) && event && Object.keys(event).length===2,'invalid Ship event');
      if(event.type==='before-app-ship' && Object.hasOwn(event,'ticket')) {
        return {status:'captured',selection:this.begin(event.ticket)};
      }
      need(event.type==='app-ship-completed' && Object.hasOwn(event,'envelope'),'unknown Ship event');
      return {status:this.finish(event.envelope)};
    },
    begin(ticket) {
      return locked(c,(s,save,used)=>{
        const a=approvals(ticket,c,Date.now()), selection=hash(a);
        need(!used.has(selection) && (!s.pending || s.pending.selection===selection), 'another or spent selection');
        const guard=()=>fence(c,platform,a,s.highWater);
        guard(); remote.route();
        need(remote.protectedRefs()===true && remote.head('main')===a.base &&
          remote.head('factory_board')===a.before && a.items.every(i=>remote.head(i.branch)===i.head),
          'unprotected or stale selection');
        guard();
        const captured=Date.now(); approvals(ticket,c,captured);
        if (!s.pending) {s.pending={selection,ticket,captured}; save();}
        return selection;
      });
    },
    finish(envelope) {
      return locked(c,(s,save,used)=>{
        const b=authorize(envelope,c), id=identity(b);
        need(token(b.selection) && oid(b.sha) && oid(b.done),'missing selection binding');
        const binding=hash({...id,mode:b.mode,base:b.base,before:b.before,items:b.items,
          run:b.run,attempt:b.attempt,completedAt:b.completedAt});
        const prior=s.completed.find(e=>e.selection===id.selection);
        if(prior) {
          need(prior.binding===binding && hash(identity(prior))===hash(id),'conflicting duplicate');
          return 'duplicate';
        }
        const p=s.pending;
        need(p && p.selection===b.selection && Number.isSafeInteger(p.captured) &&
          ![id.selection,id.sha,id.done].some(x=>used.has(x)),'missing or reused selection');
        const a=approvals(p.ticket,c,p.captured);
        need(hash(a)===b.selection && b.mode===a.mode && b.base===a.base && b.before===a.before &&
          b.code===s.highWater+1 && hash(a.items.map(pick))===hash(b.items.map(pick)), 'different selection');
        const guard=()=>{
          authorize(envelope,c);
          fence(c,platform,a,b.code,b);
          need(Number.isSafeInteger(b.completedAt) && p.captured<=b.completedAt &&
            b.completedAt<=b.issued && b.completedAt<a.expires && b.completedAt<p.ticket.review.data.expires,
          'invalid completion time');
        };
        guard();
        need(!p.binding || p.binding===binding,'reserved for another completion');
        const reserve=()=>{
          guard();
          if(!p.binding) {p.binding=binding; save();}
        };
        const result=deliver(b,guard,reserve);
        guard();
        need(p.binding===binding && ['verified','duplicate'].includes(result),'unconfirmed delivery');
        s.highWater=b.code; s.completed.push({...id,binding}); s.pending=null; save();
        return result;
      });
    }
  };
}
