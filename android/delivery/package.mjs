// The operator installs this module and pins the precompiled host JAR independently.
// Only regular app inputs from the authorized Git commit enter the build.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { snapshot } from './installed.mjs';
import { digest, need } from './release.mjs';
const pkg = 'io.github.linhui0813byte.gymcoach';
const file = (n) => `Gym-Coach-${n}.apk`;

function hostBytes({hostJar,hostDigest}) {
  const error='invalid host tool';
  try {
    need(typeof hostJar==='string' && isAbsolute(hostJar) && typeof hostDigest==='string' &&
      /^[a-f0-9]{64}$/.test(hostDigest) && realpathSync.native(hostJar)===hostJar &&
      lstatSync(hostJar).isFile(),error);
    // A worktree can have a .git file instead of a directory. Do not invoke Git here.
    for (let dir=dirname(hostJar); ; dir=dirname(dir)) {
      need(!lstatSync(join(dir,'.git'),{throwIfNoEntry:false}),error);
      if (dirname(dir)===dir) break;
    }
    const fd=openSync(hostJar,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat=fstatSync(fd);
      need(stat.isFile() && stat.nlink===1 && stat.size>0,error);
      const bytes=readFileSync(fd);
      need(digest(bytes)===hostDigest,error);
      return bytes;
    } finally { closeSync(fd); }
  } catch { throw Error(error); }
}

function history(b,c,fn) {
  const bytes=hostBytes(c);
  need(typeof c.scratch==='string' && isAbsolute(c.scratch) && !c.scratch.includes(delimiter) &&
    realpathSync.native(c.scratch)===c.scratch,
    'invalid host tool path');
  const lock = join(c.history,'.staging');
  mkdirSync(lock,{mode:0o700}); // same exclusion as manual staging; never steal
  try {
    const work = mkdtempSync(join(c.scratch,'gc-host-'));
    try {
      const {jdk,sdk}=snapshot(c,work);
      // Never reopen the installed path or put the app or working directory on the host classpath.
      const jar=join(work,'host.jar'), out=join(work,'app');
      writeFileSync(jar,bytes,{flag:'wx',mode:0o400});
      mkdirSync(out);
      const tools=join(sdk,'build-tools/35.0.0');
      const env={PATH:`${jdk}/bin:/usr/bin:/bin`,JAVA_HOME:jdk,
        GC_VERSION_CODE:String(b.code),GC_SIGNER_SHA256:c.fingerprint,GIT_CONFIG_GLOBAL:'/dev/null',
        GIT_CONFIG_NOSYSTEM:'1',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:''};
      const run = (name,args,credentials={},cwd=out)=>execFileSync(name,args,{
        cwd,env:{...env,HOME:cwd,TMPDIR:cwd,...credentials},
        maxBuffer:16*1024*1024,timeout:120000,stdio:['ignore','pipe','pipe']});
      const cp=[jar,join(tools,'lib/apksigner.jar')].join(delimiter);
      const host=(op,credentials)=>run(join(jdk,'bin/java'),['-cp',cp,pkg+'.Delivery',op,c.history,String(b.code),
        b.items.map(i=>i.id).join(', '),b.sha,c.cert],credentials,work);
      return fn({out,lock,run,host,tools,jdk,sdk});
    } finally { rmSync(work,{recursive:true,force:true}); }
  } finally { rmSync(lock,{recursive:true,force:true}); }
}

function unsigned({out,run,tools,jdk,sdk},b,c) {
  const git=(...args)=>run('/usr/bin/git',['--git-dir='+c.mirror,'-c','core.hooksPath=/dev/null',...args]);
  need([b.sha,c.baseline].every(x=>typeof x==='string' && /^[0-9a-f]{40}$/.test(x)) &&
    git('cat-file','-t',b.sha).toString()==='commit\n','invalid tree');
  git('merge-base','--is-ancestor',c.baseline,b.sha);
  // Reuse the previous verified light seed only while its inputs stay pinned.
  git('diff','--quiet','--no-ext-diff','--no-textconv',c.baseline,b.sha,'--',
    'content','data','schema','scripts','src','android/catalog.mjs','android/resources.json','package-lock.json');
  const tree=git('ls-tree','-r','-z',b.sha,'--','android/src','android/res','android/AndroidManifest.xml');
  const sources=[];
  for(const line of tree.toString().split('\0').slice(0,-1)) {
    const match=/^100644 blob ([0-9a-f]{40})\tandroid\/(src\/[A-Za-z_$][\w$]*\.java|res\/[\w+-]+\/\w+\.xml|AndroidManifest\.xml)$/.exec(line);
    need(match,'unexpected Android input');
    const path=join(out,match[2]);
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,git('cat-file','blob',match[1]),{flag:'wx'});
    if (path.endsWith('.java')) sources.push(path);
  }
  need(sources.length,'missing Android sources');
  for (const dir of ['classes','dex','assets']) mkdirSync(join(out,dir));
  const prior = join(c.history,String(b.code-1),file(b.code-1));
  for (const [name,pin] of [['resources.txt',c.seed],['library.json',c.library]]) {
    const bytes=run('/usr/bin/unzip',['-p',prior,'assets/'+name]);
    need(digest(bytes)===pin,'unapproved seed or library');
    writeFileSync(join(out,'assets',name),bytes);
  }
  const label=`0.0.${b.code}`, platform=join(sdk,'platforms/android-35/android.jar');
  writeFileSync(join(out,'assets/version.txt'),label);
  run(tools+'/aapt2',['compile','--dir','res','-o','res.zip']);
  run(tools+'/aapt2',['link','-I',platform,'--manifest','AndroidManifest.xml','--java','gen',
    '--version-code',String(b.code),'--version-name',label,'-A','assets','-0','png','-o','base.apk','res.zip']);
  // Only the explicit sources and AAPT's R.java. No processors, implicit sources or host classes.
  run(join(jdk,'bin/javac'),['-proc:none','-implicit:none','-classpath','classes','-sourcepath','classes',
    '-encoding','UTF-8','-source','8','-target','8','-bootclasspath',
    platform+':'+tools+'/core-lambda-stubs.jar','-d','classes',...sources,'gen/'+pkg.replaceAll('.','/')+'/R.java']);
  run(join(jdk,'bin/jar'),['cf','app.jar','-C','classes','.']);
  run(tools+'/d8',['--release','--min-api','26','--lib',platform,'--output','dex','app.jar']);
  run('/usr/bin/zip',['-q','-j','base.apk','dex/classes.dex']);
  run(tools+'/zipalign',['4','base.apk','aligned.apk']);
  run(tools+'/zipalign',['-c','4','aligned.apk']);
  const info=run(tools+'/aapt2',['dump','badging','aligned.apk']).toString();
  need(info.startsWith(`package: name='${pkg}' versionCode='${b.code}' versionName='${label}'`) &&
    !/^application-debuggable/m.test(info),'invalid unsigned APK');
}

export function stage(b,c,signingFiles,guard) {
  return history(b,c,ctx=>{
    const {out,lock,run,tools,host}=ctx;
    if (existsSync(join(c.history,String(b.code)))) { host('verify'); return true; }
    host('check');
    unsigned(ctx,b,c);
    const dir=join(lock,'release'); mkdirSync(dir);
    writeFileSync(join(dir,'resources.txt'),readFileSync(join(out,'assets/resources.txt')));
    guard();
    const {GC_STORE_PASS_FILE,GC_KEYSTORE}=signingFiles();
    run(tools+'/apksigner',['sign','--ks',GC_KEYSTORE,'--ks-type','PKCS12','--ks-key-alias','gymcoach',
      '--ks-pass','file:'+GC_STORE_PASS_FILE,'--v4-signing-enabled','false','--out',join(dir,file(b.code)),'aligned.apk']);
    guard();
    host('advance',{GC_KEYSTORE,GC_STORE_PASS_FILE});
    return true;
  });
}
export function verifyPair(b,c) {
  return history(b,c,({host,run})=>{
    host('verify');
    const dir=join(c.history,String(b.code)), apk=file(b.code);
    need(digest(readFileSync(join(dir,'resources.txt')))===c.seed &&
      digest(run('/usr/bin/unzip',['-p',join(dir,apk),'assets/library.json']))===c.library,'seed drift');
    return {[apk]:readFileSync(join(dir,apk)),'update-v2.txt':readFileSync(join(dir,'update-v2.txt'))};
  });
}
