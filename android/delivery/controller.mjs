// Protected host entry point. Never run this from a repository checkout or an Actions runner.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyBatch } from './policy.mjs';
import { authorize, digest, verifyDevice, need, publish } from './release.mjs';
import { reservations } from './reservation.mjs';
import { verifyActionsCheck, verifyCI } from './ci.mjs';
import { stage, verifyPair } from './package.mjs';

const slug='linhui0813-byte/gym-coach';
const endpoint=`repos/${slug}/`;
const workflow='.github/workflows/gym-coach-android.yml';
const positive=n=>Number.isSafeInteger(n) && n>0;

// Never look up a run by its display name or by the latest green status.
export function discoverPush(api,sha,c) {
  need(c.workflow===471302786 && c.repoId===1341805669 && typeof sha==='string' &&
    /^[0-9a-f]{40}$/.test(sha) && sha!=='0'.repeat(40),'invalid CI request');
  const def=api('actions/workflows/'+c.workflow);
  need(def.state==='active' && def.path===workflow && def.id===c.workflow,'wrong workflow');
  const runs=api(`actions/workflows/${c.workflow}/runs?event=push&branch=main&head_sha=${sha}`);
  need(runs.total_count===1 && runs.workflow_runs?.length===1,'ambiguous push CI');
  const [{id:run,run_attempt:attempt}]=runs.workflow_runs;
  need(positive(run) && positive(attempt),'missing CI identity');
  const path='actions/runs/'+run;
  const current=api(path);
  const result=api(`${path}/attempts/${attempt}/jobs?per_page=100`);
  need(result.total_count===1,'CI evidence missing');
  verifyCI(current,result.jobs,{sha,run,attempt},c);
  const [job]=result.jobs;
  verifyActionsCheck(current,job,api('check-runs/'+job.id));
  return {run,attempt};
}

// All network I/O is outbound, via the administrator-installed proxy and GH CLI.
// Fixed hosts, fixed repo, numeric IDs only. No URLs from a release or a receipt.
export function github(home, cwd) {
  const invoke=(args,input)=>execFileSync(join(home,'.local/bin/morph-download-via-proxy'),['--github',...args],{
    cwd,input,timeout:90000,maxBuffer:64*1024*1024,stdio:['pipe','pipe','pipe'],
    env:{HOME:home,PATH:process.env.PATH,GH_HOST:'github.com',GH_REPO:slug,GH_PROMPT_DISABLED:'1',
      GH_NO_UPDATE_NOTIFIER:'1',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'}});
  const api=(path,...args)=>JSON.parse(invoke(['gh','api',path ? endpoint+path : endpoint.slice(0,-1),...args]));
  const all=path=>api(path+'?per_page=100','--paginate','--slurp').flat();
  const post=(path,data,method='POST')=>JSON.parse(invoke(['gh','api',endpoint+path,'-X',method,'--input','-'],JSON.stringify(data)));
  return {
    route(){
      const observed=invoke(['curl','-fsSI','--max-time','10','-o','/dev/null','-w','%{remote_ip}:%{remote_port}','https://github.com/']);
      need(observed.toString()==='127.0.0.1:7897','proxy not verified');
    },
    fetch(){
      invoke(['git','-c','credential.useHttpPath=true','-c','credential.helper=',
        '-c','credential.helper=!gh auth git-credential','-c','core.hooksPath=/dev/null',
        'fetch','--no-tags','--no-recurse-submodules',`https://github.com/${slug}.git`,
        '+refs/heads/*:refs/remotes/origin/*']);
    },
    protectedRefs(){
      return api('').id===1341805669 && api('branches/main').protected===true &&
        api('branches/factory_board').protected===true;
    },
    discover(sha,c){
      need(this.protectedRefs(),'unprotected repository');
      return discoverPush(api,sha,c);
    },
    evidence(b,c){
      const {run,attempt}=this.discover(b.sha,c);
      return b.run===run && b.attempt===attempt;
    },
    head(name){return api('git/ref/heads/'+name).object.sha;},
    inspect(){
      const tags=Object.fromEntries(all('tags').map(t=>[t.name,t.commit.sha]));
      const releases=all('releases');
      const latest=api('releases/latest').tag_name;
      return {tags,releases,latest};
    },
    create:(tag,sha,body)=>post('releases',{tag_name:tag,name:tag,target_commitish:sha,body,draft:true,prerelease:false}),
    upload:(id,name,bytes)=>invoke(['gh','api',`https://uploads.github.com/${endpoint}releases/${id}/assets?name=${encodeURIComponent(name)}`,
      '-X','POST','-H','Content-Type: application/octet-stream','--input','-'],bytes),
    download:a=>invoke(['gh','api',endpoint+'releases/assets/'+a.id,'-H','Accept: application/octet-stream']),
    promote:id=>post('releases/'+id,{draft:false,prerelease:false,make_latest:'true'},'PATCH'),
    publicBytes:(tag,name)=>invoke(['curl','--proto','=https','--proto-redir','=https','--max-redirs','2','-fsSL',
      `https://github.com/${slug}/releases/`+(name==='update-v2.txt'?'latest/download/':`download/${tag}/`)+name])
  };
}

// Installed on the trusted observer, not in the Ship manager or the runner.
// inspect() reads its protected append-only execution record. Never accept
// merge data, a destination, a shell command or an assertion from the caller.
export function shipAdapter(c,observer,source=github(c.home,c.mirror)) {
  const send=event=>observer.send(Buffer.from(JSON.stringify(event)));
  return {
    before(){
      const ticket=observer.request();
      const selection=digest(JSON.stringify(ticket.selection.data));
      const ack=send({type:'before-app-ship',ticket});
      need(ack?.status==='captured' && ack.selection===selection,'selection not captured');
      return ack;
    },
    after(selection){
      need(typeof selection==='string' && /^[0-9a-f]{64}$/.test(selection),'invalid selection');
      const record=observer.inspect(selection);
      const {base,before,done,sha,items,mode,completedAt}=record;
      need(record.selection===selection && record.repoId===c.repoId && record.policy===c.policy &&
        record.appPass===true && record.mainPushed===true && record.boardPushed===true &&
        record.testsPassed===true && record.status==='completed' && record.authority==='approved' &&
        record.review==='independent-pass' && Number.isSafeInteger(completedAt) && completedAt>=c.activated &&
        completedAt<=Date.now() && Array.isArray(items) && items.length && items.at(-1).merge===sha,
      'incomplete Ship observation');
      source.route();
      const {run,attempt}=source.discover(sha,c);
      // Atomic external reservation for this one observed Ship, not +1 on retry.
      const {code,lease}=observer.allocate(selection,sha,done,run,attempt);
      const issued=Date.now();
      const data={kind:'gym-coach/app-ship/v1',repoId:c.repoId,policy:c.policy,issued,expires:issued+3600000,
        selection,completedAt,mode,base,before,done,sha,items,run,attempt,code,lease,status:'completed',
        authority:'approved',review:'independent-pass',checks:'passed',publisher:'exclusive-v2',legacyPublisher:false};
      const envelope=observer.attest(data);
      need(JSON.stringify(authorize(envelope,c))===JSON.stringify(data),'wrong observer attestation');
      const ack=send({type:'app-ship-completed',envelope});
      need(ack?.status==='verified' || ack?.status==='duplicate','delivery unconfirmed');
      return ack;
    }
  };
}

// No event carries a network adapter, policy, paths, or authority. The operator
// binds trusted capabilities once; the isolated smoke harness substitutes a feed.
export function supervisor(c,host,remote=github(c.home,c.mirror)) {
  return reservations(c,host,remote,(b,guard,reserve)=>deliver(c,b,host,remote,guard,reserve));
}

export function complete(c,envelope,host) {
  return supervisor(c,host).finish(envelope);
}

function deliver(c,b,host,remote,lease,reserve) {
  const tag=`android-v0.0.${b.code}`;
  const git=(...args)=>execFileSync('/usr/bin/git',['--git-dir='+c.mirror,...args],{
    env:{PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
      GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:''}});
  lease();
  remote.route(); remote.fetch();
  verifyBatch(c.mirror,b);
  const board=git('rev-parse','refs/remotes/origin/factory_board').toString().trim();
  const bytes=git('cat-file','blob',b.sha+':'+workflow);
  need(digest(bytes)===c.workflowDigest && bytes.equals(readFileSync(new URL('./ship-ci.yml.in',import.meta.url))),
    'workflow not pinned');
  function guard(){
    lease();
    need(remote.evidence(b,c)===true,'missing CI evidence');
    for(const i of b.items) need(remote.head(i.branch)===i.head,'reviewed branch moved');
    need(remote.head('factory_board')===board && remote.head('main')===b.sha,'stale Ship');
    lease();
  }
  guard();
  reserve();
  return publish(c.journal,b,{
    ...remote,guard,
    stage(){
      let requested=false;
      try {
        return stage(b,c,()=>{
          requested=true;
          return host.signingFiles(b.lease);
        },guard);
      } finally {
        if(requested) need(host.closeSigning(b.lease)===true,'credential cleanup failed');
      }
    },
    verify(){
      const pair=verifyPair(b,c);
      lease();
      need(host.backup(b)===true,'verified history backup required');
      return pair;
    },
    device:apk=>verifyDevice(host.deviceReceipt(apk),c,b,apk),
    create:body=>remote.create(tag,b.sha,body),
    publicBytes:name=>remote.publicBytes(tag,name)
  });
}
