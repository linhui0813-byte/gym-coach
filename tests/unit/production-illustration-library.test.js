// @vitest-environment jsdom
import { beforeAll, afterAll, beforeEach, expect, it } from 'vitest';
import { renderIllustrationLibrary } from '../../src/illustration-library.js';
const make=(tail,name,group,subgroup)=>({sourceKey:`spike-00000000-0000-4000-8000-00000000000${tail}`,name,equipment:'Bodyweight',origin:'standalone',classification:{sourceName:name,group,subgroup},muscles:['Target muscle'],image:{src:`/media/illustrations/spike-00000000-0000-4000-8000-00000000000${tail}/v1-${'a'.repeat(12)}.png`,sha256:'a'.repeat(64)}});
let root,ids,listener;
beforeAll(()=>{Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value(){this.open=true;}});Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value(){this.open=false;this.dispatchEvent(new Event('close'));}});});
afterAll(()=>{delete HTMLDialogElement.prototype.showModal;delete HTMLDialogElement.prototype.close;});
beforeEach(()=>{document.body.replaceChildren();root=document.createElement('section');document.body.append(root);ids=[];listener=null;});
function render(entries){renderIllustrationLibrary(root,{libraryVersion:1,entries},[],{selection:{toggle(id){ids=ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];listener({ids});},subscribe(fn){listener=fn;fn({ids});}}});}
it('keeps selected cards across primary and branch filters and resets the child on parent changes',()=>{const a=make('1','Squat','legs','quadriceps'),b=make('2','Hinge','legs','hamstrings'),c=make('3','Bridge','glutes','gluteus-maximus');render([a,b,c]);root.querySelector(`[data-exercise-id="${a.sourceKey}"] h2`).click();root.querySelector('[data-group="legs"]').click();root.querySelector('[data-subgroup="hamstrings"]').click();expect(root.querySelectorAll('article')).toHaveLength(1);expect(root.querySelector('article h2').textContent).toBe('Hinge');root.querySelector('[data-group="glutes"]').click();expect(root.querySelector('[data-subgroup="all"]').getAttribute('aria-pressed')).toBe('true');root.querySelector('[data-clear-filters]').click();expect(root.querySelector(`[data-select-exercise="${a.sourceKey}"]`).checked).toBe(true);expect(root.querySelector('.illustration-card--selected h2').textContent).toBe('Squat');});
it('uses a distinct enlarge button and keyboard checkbox without toggling enlargement',()=>{render([make('1','Push-up','chest',null)]);const checkbox=root.querySelector('input');checkbox.checked=true;checkbox.dispatchEvent(new Event('change'));expect(ids).toHaveLength(1);const trigger=root.querySelector('button[aria-label^="Enlarge"]');trigger.click();expect(document.querySelector('dialog').open).toBe(true);expect(ids).toHaveLength(1);document.querySelector('dialog button').click();expect(document.querySelector('dialog')).toBe(null);expect(document.activeElement).toBe(trigger);root.querySelector('article img').click();expect(ids).toHaveLength(0);});
it('shows empty categories and supports an empty approved registry',()=>{render([make('1','Push-up','chest',null)]);root.querySelector('[data-group="arms"]').click();expect(root.querySelector('.illustration-library__empty').hidden).toBe(false);expect(root.querySelector('[data-filter-results]').textContent).toBe('Showing 0 of 1 exercises');render([]);expect(root.querySelectorAll('article')).toHaveLength(0);expect(root.textContent).toContain('Showing 0 of 0 exercises');});

const alphabeticalFixture = () => [
  make('1', 'Zottman curl', 'arms', 'biceps'),
  make('2', 'alternating curl', 'arms', 'biceps'),
  make('3', 'squat', 'legs', 'quadriceps'),
  make('4', 'Leg press', 'legs', 'quadriceps'),
  make('5', 'Bridge', 'glutes', 'gluteus-maximus'),
  make('6', 'Abduction', 'glutes', 'gluteus-medius-minimus'),
  make('7', 'Lat pulldown', 'back', 'lats'),
  make('8', 'Barbell row', 'back', 'upper-middle-back'),
  make('9', 'Push-up', 'chest', 'mid-lower-chest'),
  make('a', 'Bench press', 'chest', 'mid-lower-chest'),
  make('b', 'Upright row', 'shoulders', 'side-delts'),
  make('c', 'Lateral raise', 'shoulders', 'side-delts'),
  make('d', 'Wood chop', 'core', 'obliques'),
  make('e', 'Ab crunch', 'core', 'abs')
];
const alphabeticalNames = ['Ab crunch', 'Abduction', 'alternating curl', 'Barbell row', 'Bench press', 'Bridge', 'Lat pulldown', 'Lateral raise', 'Leg press', 'Push-up', 'squat', 'Upright row', 'Wood chop', 'Zottman curl'];
const visibleNames = () => [...root.querySelectorAll('article h2')].map(h => h.textContent);

it('shows A-Z names in All, every body region and each child category', () => {
  const entries = alphabeticalFixture();
  const byName = new Map(entries.map(e => [e.name, e]));
  render(entries);
  expect(visibleNames()).toEqual(alphabeticalNames);
  const regions = {
    back: ['Barbell row', 'Lat pulldown'], chest: ['Bench press', 'Push-up'],
    shoulders: ['Lateral raise', 'Upright row'], arms: ['alternating curl', 'Zottman curl'],
    legs: ['Leg press', 'squat'], core: ['Ab crunch', 'Wood chop'], glutes: ['Abduction', 'Bridge']
  };
  for (const [group, names] of Object.entries(regions)) {
    root.querySelector(`[data-group="${group}"]`).click();
    expect(visibleNames()).toEqual(names);
    for (const button of root.querySelectorAll('[data-subgroup]')) {
      button.click();
      expect(visibleNames()).toEqual(names.filter(name => button.dataset.subgroup === 'all' || byName.get(name).classification.subgroup === button.dataset.subgroup));
    }
    root.querySelector('[data-clear-filters]').click();
    expect(visibleNames()).toEqual(alphabeticalNames);
  }
});

it('renders the same exercise identities for every rotation and reversal without mutating the manifest', () => {
  const entries = alphabeticalFixture();
  const expectedIds = alphabeticalNames.map(name => entries.find(e => e.name === name).sourceKey);
  for (let offset = 0; offset < entries.length; offset++) {
    const rotated = [...entries.slice(offset), ...entries.slice(0, offset)];
    for (const permutation of [rotated, [...rotated].reverse()]) {
      Object.freeze(permutation);
      const before = JSON.stringify(permutation);
      render(permutation);
      expect([...root.querySelectorAll('article')].map(c => c.dataset.exerciseId)).toEqual(expectedIds);
      expect(JSON.stringify(permutation)).toBe(before);
    }
  }
});
