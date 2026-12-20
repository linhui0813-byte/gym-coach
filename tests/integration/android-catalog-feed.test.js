import {expect, it} from 'vitest';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {exportLibrary} from '../../android/catalog.mjs';

it('delivers all exercise titles, groups, equipment and muscles without needing another APK',async () => {
  const dir=await mkdtemp(join(tmpdir(),'catalog-feed-'));
  try {
    const dest=join(dir,'assets');
    const body=await exportLibrary(process.cwd(),dest,{mode:'light'});
    const {entries}=JSON.parse(await readFile(join(dest,'library.json')));
    const actual=body.trimEnd().split('\n').slice(5).map(line=>{
      const [id,,,,,order,group,...encoded]=line.split('\t');
      return [Number(order),id,group,...encoded.map(t=>Buffer.from(t,'base64').toString('utf8'))];
    }).sort((a,b)=>a[0]-b[0]);
    expect(actual[0][0]).toBe(1);
    expect(actual).toEqual(entries.map((e,i)=>[i+1,e.sourceKey,e.classification.group,e.name,e.equipment,...e.muscles]));
  } finally { await rm(dir,{recursive:true,force:true}); }
});

it('can withdraw an illustration without withdrawing the exercise or binding a new asset', async () => {
  const {resourcePayload}=await import('../../android/catalog.mjs');
  const {createHash}=await import('node:crypto');
  const bytes=Buffer.from('fixture');
  const hash=createHash('sha256').update(bytes).digest('hex');
  const tail=`example_1_1/v1-${hash.slice(0,12)}.png`;
  const entry={sourceKey:'example:1:1',image:{src:'/media/illustrations/'+tail,sha256:hash},
    name:'Fixture',equipment:'Bench',classification:{group:'back'},muscles:['Lats']};
  const revision={version:8,commit:'a'.repeat(40),omitImages:[entry.sourceKey]};
  const body=resourcePayload([entry],[{tail,bytes}],revision);
  expect(body.split('\n')[5].split('\t').slice(0,7)).toEqual([entry.sourceKey,'-','-','0','-','1','back']);
  expect(()=>resourcePayload([entry],[{tail,bytes}],{...revision,omitImages:['unknown']})).toThrow();
  expect(()=>resourcePayload([entry],[{tail,bytes:Buffer.from('damaged')}],revision)).toThrow();
});
