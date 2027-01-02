import { beforeAll, afterAll, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Run the adapter and drop code on the JVM. The view boundary records the
// bound text, image and scroll position without requiring an Android SDK.
const source = name => readFileSync(`android/src/${name}.java`, 'utf8');
function section(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a);
  if (a < 0 || b < 0) throw Error(`Missing Java section ${start} ... ${end}`);
  return text.slice(a, b);
}

let dir;
afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'drag-'));
  const activity = source('CoachActivity'), list = source('ListDrag'), details = source('ExerciseCard');
  const fixture = sourceFixture()
    .replace('// adapters', section(activity, 'private void move(', 'private void applyFeedback('))
    .replace('// fields', section(list, 'private ImageView card', 'ListDrag(Context'))
    .replace('// binding', section(list, 'boolean active()', 'handle.setOnClickListener') +
      'handle.move = move; handle.position = position; handle.destination = destination; }')
    .replace('// snapshot', section(list, '// Snapshot only', 'GradientDrawable paper'))
    .replace('// hover', section(list, 'private int updateGap()', 'private int direction()'))
    .replace('// finish', section(list, 'void cancel() { if (active())', '@Override public void setAdapter'))
    .replace('// details', details.slice(details.indexOf('void bind(')));
  const file = join(dir, 'CoachActivity.java');
  writeFileSync(file, fixture);
  execFileSync('javac', ['--release', '8', '-encoding', 'UTF-8', '-d', dir, file,
    ...['Coach', 'WorkoutStore', 'SavedRows', 'RowDrag'].map(name => `android/src/${name}.java`)]);
}, 15000);

function run(mode, finish = 'drop') {
  return execFileSync('java', ['-cp', dir, 'io.github.linhui0813byte.gymcoach.CoachActivity',
    join(dir, mode), mode, finish], { encoding: 'utf8' }).trim().split('\n');
}

for (const mode of ['preview', 'saved']) {
  it(`${mode} binds the proposed exercise numbers through reversal, drop and cancel`, () => {
    const [past, back, committed] = run(mode);
    expect.soft(past).toBe('A1 C2 D3 B4');
    expect.soft(back).toBe('A1 C2 B3 D4');
    expect.soft(committed).toBe('A1 C2 B3 D4');
    expect(run(mode, 'cancel')[2]).toBe('A1 B2 C3 D4');
  });

  it(`${mode} redraws the lifted title and agrees with the spoken positions`, () => {
    const result = run(mode);
    expect.soft(result.slice(3, 5)).toEqual(['4. B', '3. B']);
    expect.soft(result[5]).toBe('1. A|2. C|3. B|4. D');
    expect(result[6]).toBe('1 2 3 4');
  });

  it(`${mode} retains either clipped edge on drop and reveals offscreen menu moves`, () => {
    const base = mode === 'preview' ? 0 : 2;
    expect.soft(run(mode)[7]).toBe(`${base + 1} -17`); // B settles at a clipped bottom edge
    expect.soft(run(mode, 'first')[7]).toBe(`${base + 2} -31`); // B is itself clipped at the top
    expect(run(mode, 'menu')[7]).toBe(`${base + 2} 0`);
  });
}

it('numbers headers and children locally when the expanded group moves', () => {
  expect(run('header')).toEqual(['workout 2, Third', 'workout 3, Day', 'A1 B2 C3 D4', 'workout 3, Day']);
});

function sourceFixture() {
  return `
package io.github.linhui0813byte.gymcoach;
import java.nio.file.*;
import java.util.*;
import java.util.function.*;

class CoachActivity {
    Coach coach;
    final Map<String,Exercise> exercises = new HashMap<>();
    final View ui = new View(), screen = ui, illustrations = ui;
    final ListDrag list = new ListDrag();
    static final int PAPER=0, BLUE=0, VISIBLE=0, GONE=8;
    static class Gravity { static final int CENTER_VERTICAL=0, START=0; }
    static class ClassicIcon { enum Mark { ADD } }
    static class Exercise { String name, equipment="", shortEquipment="", image=""; }
    interface OnClickListener { void click(View v); }
    static class View {
        int top, edge; float alpha=1;
        String text="", description=""; IntConsumer move; IntUnaryOperator position, destination;
        void setText(String s){ text=s; } void setContentDescription(String s){ description=s; }
        int getTop(){ return top; } int getHeight(){ return 80; } int getBottom(){ return top+80; } int getWidth(){return 300;}
        float getY(){ return top; } float getAlpha(){ return alpha; } void setAlpha(float a){ alpha=a; }
        void draw(Canvas c){ c.image.text=((ExerciseRow)this).details.title.text; }
        void setTranslationY(float y){} float getTranslationY(){ return 0; }
        void setOnClickListener(OnClickListener l){} void setEnabled(boolean b){} void setVisibility(int n){}
        void setClickable(boolean b){} void setFocusable(boolean b){} void bindDraft(Coach c){}
        void clear(Object... a){} void load(Object... a){} void cancel(){} void start(){} void invalidate(){}
        View animate(){ return this; } void remove(View v){} int dp(int i){return i;}
        Button button(String s,OnClickListener l){return null;} void surface(Object... a){}
        View icon(Object... a){return null;}
    }
    static class Button extends View {
        void setGravity(int g){} void setPaddingRelative(int... p){} void setCompoundDrawablePadding(int n){}
        void setCompoundDrawablesRelativeWithIntrinsicBounds(Object... a){}
    }
    static class ViewGroup extends View {}
    enum Mode { SAVED }
    class Details extends View {
        View title=new View(), equipment=ui, arrow=ui, fallback=ui, picture=ui; int size; Mode mode;
        // details
    static class Bitmap {
        enum Config { ARGB_8888 }
        static Bitmap createBitmap(int w,int h,Config c){return new Bitmap();}
        String text; void eraseColor(int color){text="";}
    }
    static class ImageView extends View { Bitmap image; ImageView(Object c){} void setImageBitmap(Bitmap b){image=b;} }
    static class Canvas { Bitmap image; Canvas(Bitmap b){image=b;} }
    static class ValueAnimator { static boolean areAnimatorsEnabled(){return false;} }
    static class SparseArray<T> extends HashMap<Integer,T> { SparseArray(int n){super(n);} }
    class ExerciseRow extends View { View grip=new View(); Details details=new Details(); }
    class PreviewRow extends ExerciseRow { View remove=ui; PreviewRow(Object... args){} }
    static class WorkoutCard extends View {
        View grip=new View();
        static class Header extends WorkoutCard {
            View rename=new View(), delete=rename, summary=rename;
            Header(Object... args){} void bind(String name,String size,boolean open,String label,boolean edit){text=label;}
        }
        static class Movement extends WorkoutCard {
            Details detail; Movement(CoachActivity a,Object... args){detail=a.new Details();} void editing(boolean b){}
            @Override void draw(Canvas c){c.image.text=detail.title.text;}
        }
    }
    abstract class BaseAdapter {
        public abstract int getCount(); public abstract Object getItem(int i); public abstract long getItemId(int i);
        public abstract int getViewTypeCount(); public abstract int getItemViewType(int i);
        public abstract View getView(int i,View old,ViewGroup parent);
        public boolean hasStableIds(){return false;} void notifyDataSetChanged(){}
    }
    class ListDrag {
        // fields
        BaseAdapter adapter; View grip, slide=ui;
        Object getContext(){return null;}
        void lift(View row){
            // snapshot
        }
        int first, offset, count=4; float fingerY, grabY=40; SparseArray<Float> shifts=new SparseArray<>(4);
        BaseAdapter getAdapter(){return adapter;} int getChildCount(){return count;}
        int getFirstVisiblePosition(){return first;} int getLastVisiblePosition(){return first+count-1;}
        int getPaddingTop(){return 6;} int getPaddingBottom(){return 10;} int getHeight(){return 134;}
        void setSelection(int i){setSelectionFromTop(i,0);}
        void setSelectionFromTop(int i,int y){first=i; offset=y;}
        void layoutChildren(){first-=offset/80; offset%=80;}
        View getChildAt(int i){
            if(i<0 || i>=count)return null;
            View v=adapter.getView(first+i,null,null); v.top=6+offset+i*80; return v;
        }
        void stopEdgeScroll(){} void requestDisallowInterceptTouchEvent(boolean b){}
        void post(Runnable r){} View getOverlay(){return ui;}
        // binding
        // hover
        // finish
    }
    void showDraftFeedback(String s){} void finishEdit(Coach.Change c,String s){}
    void refreshDraft(){((Preview)list.adapter).refresh(); list.setSelection(0);}
    Workouts showWorkouts(){Workouts a=new Workouts(); list.adapter=a; list.setSelection(0); return a;}
    void closeSubview(){} void render(){} void enlarge(Exercise e){} void rename(SavedRows.Row r){}
    void askDelete(SavedRows.Row r){} String exerciseCount(int n){return ""+n;}
    // adapters
    String titles, grips, parent;
    String order(int base){
        StringJoiner labels=new StringJoiner(" "), printed=new StringJoiner("|"), positions=new StringJoiner(" ");
        for(int i=base;i<base+4;i++){
            View row=list.adapter.getView(i,null,null);
            Details d=row instanceof PreviewRow?((PreviewRow)row).details:((WorkoutCard.Movement)row).detail;
            String grip=(row instanceof PreviewRow?((PreviewRow)row).grip:((WorkoutCard)row).grip).description;
            labels.add(d.description.split("for ")[1].substring(0,1)+d.description.split(" ")[1].replace(".",""));
            printed.add(d.title.text); positions.add(grip.split("position ")[1].split(" ")[0]);
            if(grip.contains(" in "))parent=grip.split(" in ")[1].split(", position")[0];
        }
        titles=printed.toString(); grips=positions.toString(); return labels.toString();
    }
    void run(String[] args) throws Exception {
        List<String> ids=Arrays.asList("A","B","C","D");
        WorkoutStore store=new WorkoutStore(Paths.get(args[0]));
        store.write(Arrays.asList(new Workout("First",ids),new Workout("Day",ids),new Workout("Third",ids)));
        coach=new Coach(ids,id->"back",store);
        for(String id:ids){Exercise e=new Exercise();e.name=id;exercises.put(id,e);coach.toggle(id);}
        boolean preview=args[1].equals("preview"), header=args[1].equals("header");
        if(preview){coach.openPreview();list.adapter=new Preview();}
        else {coach.show(Coach.Tab.WORKOUTS);coach.open(1);coach.toggleEdit();showWorkouts();}
        int base=preview||header?0:2;
        list.first=base;
        View row=list.getChildAt(1);
        View handle=preview?((PreviewRow)row).grip:((WorkoutCard)row).grip;
        if(args[2].equals("menu")){
            list.count=2;handle.move.accept(2);
            for(int i=0;i<7;i++)System.out.println("-");
        } else {
            list.session=new RowDrag(base+1,handle.destination,handle.move);
            list.session.lift(1,handle.position); list.current=()->true;
            if(header){
                list.session.hover(6,1,40,0,80,i->0,i->80);
                for(int i=1;i<=2;i++)System.out.println(list.adapter.getView(i,null,null).text);
                System.out.println(order(3));System.out.println(parent);return;
            }
            list.lift(row);
            int target=-1; List<String> lifted=new ArrayList<>();
            for(int slot:new int[]{3,2}){
                list.fingerY=6+80*slot+40; target=list.updateGap();
                System.out.println(order(base));lifted.add(list.card.image.text);
            }
            String printed=titles, spoken=grips;
            boolean first=args[2].equals("first");
            list.count=2;list.setSelectionFromTop(base+(first?2:1),first?-31:-17);
            list.finish(args[2].equals("cancel")?-1:target);
            System.out.println(order(base));lifted.forEach(System.out::println);
            System.out.println(printed);System.out.println(spoken);
        }
        System.out.println(list.first+" "+list.offset);
    }
    public static void main(String[] args) throws Exception {new CoachActivity().run(args);}
}`;
}
