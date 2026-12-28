// Protected host entry point. Never run this from a repository checkout or an Actions runner.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyBatch } from './policy.mjs';
import { authorize, digest, verifyDevice, need, publish } from './release.mjs';
import { verifyCI } from './ci.mjs';
import { stage, verifyPair } from './package.mjs';

const slug='linhui0813-byte/gym-coach';
const endpoint=`repos/${slug}/`;
const workflow='.github/workflows/gym-coach-android.yml';
const positive=n=>Number.isSafeInteger(n) && n>0;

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
    evidence(b,c){
      need(positive(c.workflow),'missing workflow ID');
      const repo=api('').id;
      need(repo===1341805669 && api('branches/main').protected===true &&
        api('branches/factory_board').protected===true,'unprotected repository');
      const def=api('actions/workflows/'+c.workflow);
      need(def.state==='active' && def.path===workflow && def.id===c.workflow,'wrong workflow');
      const runs=api(`actions/workflows/${c.workflow}/runs?event=push&branch=main&head_sha=${b.sha}`);
      need(runs.total_count===1 && runs.workflow_runs[0].id===b.run,'ambiguous push CI');
      const path='actions/runs/'+b.run;
      const attempt=api(`${path}/attempts/${b.attempt}/jobs?per_page=100`);
      need(attempt.total_count===1,'CI evidence missing');
      verifyCI(api(path),attempt.jobs,b,c);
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

// host is an isolated, independently provisioned supervisor, not arguments in an event.
// Its fence spans manual and scheduled paths and freezes the refs & writer rights.
export function complete(c,envelope,host) {
  need(c.enabled===true && c.isolated===true && positive(c.workflow) && c.repoId===1341805669 &&
    c.host && c.device && !c.host.equals(c.device) && c.policy,'not activated');
  const b=authorize(envelope,c);
  const tag=`android-v0.0.${b.code}`;
  const git=(...args)=>execFileSync('/usr/bin/git',['--git-dir='+c.mirror,...args],{
    env:{PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
      GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:''}});
  function lease() {
    authorize(envelope,c);
    const h=host.fence(b.lease);
    need(h?.exclusive===true && h.sha===b.sha && h.done===b.done && h.policy===c.policy &&
      h.appWriter==='protected-v2' && h.legacyCanPublish===false && h.permissions===true &&
      h.nextCode===b.code && h.holds===false && h.base===b.base,'no current exclusive release authority');
  }
  lease();
  const remote=github(c.home,c.mirror);
  remote.route(); remote.fetch();
  verifyBatch(c.mirror,b);
  const board=git('rev-parse','refs/remotes/origin/factory_board').toString().trim();
  const bytes=git('cat-file','blob',b.sha+':'+workflow);
  need(digest(bytes)===c.workflowDigest && bytes.equals(readFileSync(new URL('./ship-ci.yml.in',import.meta.url))),
    'workflow not pinned');
  function guard(){
    lease();
    remote.evidence(b,c);
    for(const i of b.items) need(remote.head(i.branch)===i.head,'reviewed branch moved');
    need(remote.head('factory_board')===board && remote.head('main')===b.sha,'stale Ship');
    lease();
  }
  return publish(c.journal,b,{
    ...remote,guard,
    stage:()=>stage(b,c,()=>host.signingFiles(b.lease),guard),
    verify:()=>verifyPair(b,c),
    device:apk=>verifyDevice(host.deviceReceipt(apk),c,b,apk),
    create:body=>remote.create(tag,b.sha,body),
    publicBytes:name=>remote.publicBytes(tag,name)
  });
}
