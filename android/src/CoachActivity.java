package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.PopupMenu;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import static android.view.View.*;
import static android.view.ViewGroup.LayoutParams.*;
import static android.widget.LinearLayout.HORIZONTAL;
import static android.widget.LinearLayout.VERTICAL;
import static io.github.linhui0813byte.gymcoach.Coach.Tab.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

public final class CoachActivity extends Activity {
    private static final String MOVE_HINT = "Drag a grip or use the move buttons.";
    private final Updater updater = new Updater(this);
    private Views ui;
    private Illustrations illustrations;
    private Artwork artwork;
    private Button artStatus;
    private Map<String, Exercise> exercises;
    private Coach coach;
    private DraftStore drafts;
    private boolean protectDrafts;
    private Button libraryTab, workoutsTab, preview, save, back, returnDraft;
    private TextView heading, reorderHint, empty, count;
    private LinearLayout regionStrip;
    private HorizontalScrollView filters;
    private TextView leftCue, rightCue;
    private final EnumMap<Coach.Region, Button> chips = new EnumMap<>(Coach.Region.class);
    private LinearLayout footer;
    private LinearLayout feedbackBar;
    private Runnable feedbackTimeout;
    private ListView list;
    private ListDrag drag;
    private EditText input;
    private AlertDialog dialog;
    private int libraryPosition, libraryOffset;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ui = new Views(this);
        java.nio.file.Path art = getNoBackupFilesDir().toPath().resolve("illustrations-v1");
        illustrations = new Illustrations(art);
        try {
            exercises = Exercise.read(getAssets());
        } catch (IOException | JSONException invalid) {
            exercises = Collections.emptyMap();
        }
        coach = new Coach(exercises.keySet(), id -> exercises.get(id).group,
                new WorkoutStore(getNoBackupFilesDir().toPath().resolve("workouts.bin")));
        drafts = new DraftStore(getNoBackupFilesDir().toPath().resolve("drafts.bin"));
        try { drafts.restore(coach); }
        catch (IOException | SecurityException failed) {
            protectDrafts = true;
            notice("Saved drafts couldn’t be read. The original file was left untouched.");
        }
        buildScreen();
        artwork = new Artwork(this, artStatus, illustrations, exercises.keySet(), art, this::useCatalog);
        boolean restoreList = false;
        if (state != null) {
            coach.restoreDraft(state.getString("region"), state.getStringArrayList("selection"),
                    state.getString("name", ""), state.getBoolean("preview"));
            coach.restoreAside(state.getStringArrayList("aside"), state.getString("asideName", ""));
            libraryPosition = state.getInt("position");
            libraryOffset = state.getInt("offset");
            if (state.getBoolean("workouts")) {
                coach.show(WORKOUTS);
                int opened = state.getInt("opened", -1);
                restoreList = opened < 0;
                if (opened >= 0 && opened < coach.workouts.size()) {
                    Workout candidate = coach.workouts.get(opened);
                    // Only a scroll/expansion hint. Edits always check the full snapshot.
                    if (candidate.name.equals(state.getString("openedName"))
                            && candidate.ids.hashCode() == state.getInt("openedOrder")) {
                        coach.open(opened);
                        restoreList = true;
                    }
                }
            }
        }
        render();
        if (state != null && (coach.preview || restoreList)) {
            list.setSelectionFromTop(state.getInt("listPosition"), state.getInt("listOffset"));
        }
        if (state != null && state.getBoolean("naming")) nameWorkout();
    }

    private String displayedCatalog;
    private void useCatalog(ResourceManifest manifest) {
        if (drag.active()) {
            drag.afterDrag = () -> useCatalog(manifest);
            return;
        }
        if (!manifest.identity.equals(displayedCatalog)) {
            String anchor = null;
            if (coach.browsing()) {
                rememberPosition();
                if (libraryPosition < coach.rows().size() && libraryPosition >= 0) anchor = coach.rows().get(libraryPosition);
            }
            exercises = Exercise.from(manifest);
            coach.replaceLibrary(exercises.keySet(), id -> exercises.get(id).group);
            displayedCatalog = manifest.identity;
            chips.forEach((region, chip) -> chip.setText(coach.chip(region)));
            if (coach.browsing()) {
                int restored = coach.rows().indexOf(anchor);
                if (restored >= 0) libraryPosition = restored;
                render();
                return;
            }
        }
        if (list.getAdapter() instanceof BaseAdapter) ((BaseAdapter) list.getAdapter()).notifyDataSetChanged();
    }

    private void buildScreen() {
        LinearLayout screen = ui.box(VERTICAL, 0, 0);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            screen.setOnApplyWindowInsetsListener((view, windowInsets) -> {
                Insets safe = windowInsets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return windowInsets;
            });
        }
        Button menu = ui.button("⋮", anchor -> {
            PopupMenu popup = new PopupMenu(this, anchor, Gravity.END);
            popup.getMenu().add("Check for Updates").setOnMenuItemClickListener(item -> {
                updater.check();
                return true;
            });
            popup.getMenu().add("Refresh Exercise Library").setOnMenuItemClickListener(item -> {
                artwork.refresh(); return true;
            });
            popup.getMenu().add("Offline illustrations").setOnMenuItemClickListener(item -> {
                artwork.check(); return true;
            });
            popup.getMenu().add("Import illustrations from APK").setOnMenuItemClickListener(item -> {
                artwork.pick(); return true;
            });
            popup.show();
        });
        menu.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 26);
        menu.setContentDescription("More options");
        menu.setPadding(0, 0, 0, 0);
        ui.surface(menu, PAPER, 24, 0);
        boolean shortScreen = getResources().getConfiguration().screenHeightDp < 600;
        if (!shortScreen) {
            LinearLayout brand = ui.box(HORIZONTAL, 16, 4);
            ImageView icon = new ImageView(this);
            icon.setImageResource(R.drawable.coach);
            brand.addView(icon, ui.dp(34), ui.dp(34));
            TextView title = ui.text("Gym Coach", 23, INK, true);
            title.setPadding(ui.dp(10), 0, 0, 0);
            brand.addView(title, ui.share());
            brand.addView(menu, ui.dp(48), ui.dp(48));
            screen.addView(brand, ui.fill());
        }
        LinearLayout tabs = ui.box(HORIZONTAL, 16, 0);
        libraryTab = ui.button("Exercises Library", v -> navigate(LIBRARY_TAB));
        workoutsTab = ui.button("My Workouts", v -> navigate(WORKOUTS));
        libraryTab.setSingleLine(false);
        workoutsTab.setSingleLine(false);
        tabs.addView(libraryTab, ui.share());
        tabs.addView(new View(this), ui.dp(6), 1);
        tabs.addView(workoutsTab, ui.share());
        if (shortScreen) {
            tabs.addView(new View(this), ui.dp(6), 1);
            tabs.addView(menu, ui.dp(48), ui.dp(48));
        }
        screen.addView(tabs, ui.fill());
        artStatus = ui.button("", null);
        artStatus.setVisibility(GONE);
        ui.surface(artStatus, MINT, 12, 0);
        screen.addView(artStatus, ui.fill());

        LinearLayout header = ui.box(HORIZONTAL, 16, 4);
        back = ui.button("Close", v -> closeSubview());
        header.addView(back);
        LinearLayout labels = ui.box(VERTICAL, 0, 0);
        heading = ui.text("", 15, MUTED, true);
        if (Build.VERSION.SDK_INT >= 28) heading.setAccessibilityHeading(true);
        labels.addView(heading, ui.fill());
        reorderHint = ui.text(MOVE_HINT, 13, MUTED, false);
        labels.addView(reorderHint, ui.fill());
        header.addView(labels, ui.share());
        screen.addView(header, ui.fill());

        filters = new HorizontalScrollView(this);
        filters.setHorizontalScrollBarEnabled(false);
        LinearLayout regions = ui.box(HORIZONTAL, 2, 0);
        for (Coach.Region region : Coach.Region.values()) {
            Button chip = ui.button(coach.chip(region), v -> chooseRegion(region));
            chip.setSingleLine(false);
            chip.setMaxWidth(ui.dp(getResources().getConfiguration().screenWidthDp - 36));
            chip.setEllipsize(null);
            chip.setPadding(ui.dp(14), 0, ui.dp(14), 0);
            chips.put(region, chip);
            if (regions.getChildCount() > 0) regions.addView(new View(this), ui.dp(6), 1);
            regions.addView(chip);
        }
        filters.addView(regions);
        filters.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> revealRegion());
        regionStrip = ui.box(HORIZONTAL, 0, 0);
        leftCue = edgeCue("‹");
        rightCue = edgeCue("›");
        regionStrip.addView(leftCue, ui.dp(16), WRAP_CONTENT);
        regionStrip.addView(filters, ui.share());
        regionStrip.addView(rightCue, ui.dp(16), WRAP_CONTENT);
        filters.setOnScrollChangeListener((v, x, y, oldX, oldY) -> updateCues());
        screen.addView(regionStrip, ui.fill());

        FrameLayout body = new FrameLayout(this);
        list = new ListView(this);
        drag = new ListDrag(list, ui);
        list.setItemsCanFocus(true);
        list.setDivider(new ColorDrawable(0x00000000));
        list.setSelector(new ColorDrawable(0x00000000));
        list.setPadding(ui.dp(16), ui.dp(4), ui.dp(16), ui.dp(16));
        list.setClipToPadding(false);
        body.addView(list, MATCH_PARENT, MATCH_PARENT);
        empty = ui.text("", 18, MUTED, false);
        empty.setPadding(ui.dp(28), 0, ui.dp(28), 0);
        empty.setGravity(Gravity.CENTER);
        empty.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        ScrollView emptyScroll = new ScrollView(this);
        emptyScroll.setFillViewport(true);
        emptyScroll.addView(empty, MATCH_PARENT, WRAP_CONTENT);
        body.addView(emptyScroll, MATCH_PARENT, MATCH_PARENT);
        list.setEmptyView(emptyScroll);
        screen.addView(body, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));

        feedbackBar = ui.box(HORIZONTAL, 12, 4);
        feedbackBar.setBackgroundColor(INK);
        feedbackBar.setVisibility(GONE);
        screen.addView(feedbackBar, ui.fill());

        footer = ui.box(HORIZONTAL, 12, shortScreen ? 4 : 10);
        footer.setBackgroundColor(PAPER);
        count = ui.text("", 16, INK, true);
        count.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        footer.addView(count, ui.share());
        returnDraft = WorkoutCard.action(ui, "Return to draft");
        returnDraft.setOnClickListener(v -> {
            if (drag.active()) return;
            rememberPosition();
            if (!coach.returnToDraft()) return;
            keepDrafts();
            render();
            notice(coach.aside() == null ? "Draft restored." : "Draft restored. Your other draft is set aside.");
        });
        LinearLayout.LayoutParams slot = new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.75f);
        slot.setMarginEnd(ui.dp(6));
        footer.addView(returnDraft, slot);
        preview = ui.button("Preview workout →", v -> {
            if (!coach.browsing() || !coach.canUseSelection()) return;
            rememberPosition();
            coach.openPreview();
            keepDrafts();
            render();
        });
        save = ui.button("Save workout", v -> nameWorkout());
        for (Button action : new Button[]{preview, save}) {
            action.setSingleLine(false);
            action.setEllipsize(null);
            ui.paint(action, true);
            footer.addView(action, new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.75f));
        }
        screen.addView(footer, ui.fill());
        setContentView(screen);
    }

    private TextView edgeCue(String arrow) {
        TextView cue = ui.text(arrow, 24, GREEN, true);
        cue.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 24);
        cue.setGravity(Gravity.CENTER);
        cue.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        return cue;
    }

    private void updateCues() {
        leftCue.setVisibility(filters.canScrollHorizontally(-1) ? VISIBLE : INVISIBLE);
        rightCue.setVisibility(filters.canScrollHorizontally(1) ? VISIBLE : INVISIBLE);
    }

    private void chooseRegion(Coach.Region region) {
        if (!coach.browsing()) return;
        if (coach.region == region) {
            revealRegion();
            return;
        }
        coach.filter(region);
        libraryPosition = libraryOffset = 0;
        render();
    }

    private void showFilters(boolean visible) {
        regionStrip.setVisibility(visible ? VISIBLE : GONE);
        if (!visible) return;
        chips.forEach((region, chip) -> {
            chip.setSelected(region == coach.region);
            ui.paint(chip, region == coach.region);
        });
        revealRegion();
    }

    private void revealRegion() {
        Button active = chips.get(coach.region);
        int margin = ui.dp(2);
        int left = active.getLeft() - margin;
        int right = active.getRight() + margin - filters.getWidth();
        filters.scrollTo(Math.max(right, Math.min(left, filters.getScrollX())), 0);
        updateCues();
    }

    private void rememberPosition() {
        if (coach.browsing() && list.getChildCount() > 0) {
            libraryPosition = list.getFirstVisiblePosition();
            libraryOffset = list.getChildAt(0).getTop() - list.getPaddingTop();
        }
    }

    private void navigate(Coach.Tab tab) {
        rememberPosition();
        coach.show(tab);
        render();
    }

    private void closeSubview() {
        int opened = coach.workouts.indexOf(coach.opened);
        if (!coach.back()) return;
        render();
        if (opened >= 0) list.setSelection(opened);
    }

    private void render() {
        drag.cancel();
        if (coach.feedback() == null && coach.draftUndo() == null) hideFeedback();
        boolean library = coach.tab == LIBRARY_TAB;
        libraryTab.setSelected(library);
        workoutsTab.setSelected(!library);
        ui.paint(libraryTab, library);
        ui.paint(workoutsTab, !library);
        back.setVisibility(coach.preview ? VISIBLE : GONE);
        reorderHint.setVisibility(GONE);
        reorderHint.setPadding(coach.preview ? ui.dp(12) : 0, 0, 0, 0);
        showFilters(coach.browsing() && coach.available());
        list.setDividerHeight(ui.dp(coach.browsing() ? 6 : 12));
        refreshSelection();
        heading.setPadding(coach.preview ? ui.dp(12) : 0, ui.dp(3), 0, ui.dp(3));
        if (coach.preview) {
            list.setAdapter(new Preview());
        } else if (library) {
            heading.setText(coach.available()
                    ? "Body region" : "Exercises Library");
            if (!coach.available()) {
                empty.setText("Exercise library unavailable.\nYour saved workouts are still on this device.");
            } else {
                empty.setText("No exercises in this region yet.");
            }
            List<String> ids = coach.rows();
            list.setAdapter(new Library(ids));
            if (!ids.isEmpty()) {
                list.setSelectionFromTop(Math.min(libraryPosition, ids.size() - 1), libraryOffset);
            }
        } else {
            heading.setText("Saved on this device");
            empty.setText(coach.unreadable
                    ? "Can’t read saved workouts. Your data has been left untouched."
                    : "No workouts yet\n\nSelect exercises in the library, then preview and save your workout.");
            if (!coach.unreadable && !coach.workouts.isEmpty()) {
                boolean movable = coach.workouts.size() > 1 || coach.opened != null && coach.opened.ids.size() > 1;
                reorderHint.setVisibility(movable ? VISIBLE : GONE);
            }
            list.setAdapter(new Workouts());
        }
    }

    private void refreshSelection() {
        int n = coach.selected.size();
        Workout aside = coach.aside();
        footer.setVisibility(coach.canUseSelection() || aside != null ? VISIBLE : GONE);
        returnDraft.setVisibility(aside == null ? GONE : VISIBLE);
        if (aside != null) {
            returnDraft.setContentDescription("Return to draft, " + exerciseCount(aside.ids.size())
                    + (n == 0 ? "" : ". Switch drafts and keep your edits."));
        }
        count.setVisibility(aside == null ? VISIBLE : GONE);
        preview.setVisibility(coach.browsing() && n > 0 ? VISIBLE : GONE);
        preview.setText(aside == null ? "Preview workout →" : "Preview (" + n + ") →");
        preview.setAccessibilityLiveRegion(aside == null
                ? ACCESSIBILITY_LIVE_REGION_NONE : ACCESSIBILITY_LIVE_REGION_POLITE);
        save.setVisibility(coach.preview ? VISIBLE : GONE);
        count.setText(n + " selected");
        if (coach.preview) {
            heading.setText("Selected exercises (" + n + ")");
            reorderHint.setVisibility(n > 1 ? VISIBLE : GONE);
        }
    }

    private final class Library extends BaseAdapter {
        final List<String> ids;
        Library(List<String> ids) { this.ids = ids; }
        @Override public int getCount() { return ids.size(); }
        @Override public String getItem(int index) { return ids.get(index); }
        @Override public long getItemId(int index) { return index; }
        @Override public View getView(int index, View recycled, ViewGroup parent) {
            LibraryRow row = recycled == null
                    ? new LibraryRow(CoachActivity.this, ui, illustrations) : (LibraryRow) recycled;
            String id = getItem(index);
            Exercise exercise = exercises.get(id);
            row.bind(exercise, coach.selected.contains(id), v -> {
                if (list.getAdapter() == this) enlarge(exercise);
            }, v -> {
                if (list.getAdapter() != this || !coach.toggle(id)) return;
                refreshDraft();
                showDraftFeedback(null);
            });
            return row;
        }
    }

    private void refreshDraft() {
        keepDrafts();
        if (coach.preview && list.getAdapter() instanceof Preview) {
            ((Preview) list.getAdapter()).refresh();
        } else if (coach.browsing() && list.getAdapter() instanceof Library) {
            refreshSelection();
            ((Library) list.getAdapter()).notifyDataSetChanged();
        } else {
            // Removing the last Preview row and undoing it both change screens.
            render();
        }
    }

    private void move(String id, int destination) {
        if (!(list.getAdapter() instanceof Preview) || !coach.move(id, destination)) return;
        View target = list.getChildAt(destination - list.getFirstVisiblePosition());
        int offset = target == null ? 0 : Math.max(0, Math.min(target.getTop() - list.getPaddingTop(),
                list.getHeight() - list.getPaddingTop() - list.getPaddingBottom() - target.getHeight()));
        refreshDraft();
        list.setSelectionFromTop(destination, offset);
        String name = exercises.containsKey(id) ? exercises.get(id).name : "Unavailable exercise";
        showDraftFeedback(name + " moved to position " + (destination + 1) + " of " + coach.selected.size());
    }

    private final class Preview extends BaseAdapter {
        // The adapter count must stay fixed until ListView receives its change notification.
        private final List<String> original = new ArrayList<>(coach.selected);
        private List<String> ids = original;

        void refresh() {
            ids = new ArrayList<>(coach.selected);
            notifyDataSetChanged();
            refreshSelection();
        }

        @Override public int getCount() { return ids.size(); }
        @Override public String getItem(int index) { return ids.get(index); }
        // Undo can only bring back IDs from this Preview's original selection.
        @Override public boolean hasStableIds() { return true; }
        @Override public long getItemId(int index) { return original.indexOf(getItem(index)); }
        @Override public View getView(int index, View recycled, ViewGroup parent) {
            PreviewRow row = recycled == null
                    ? new PreviewRow(CoachActivity.this, ui, illustrations) : (PreviewRow) recycled;
            String id = getItem(index);
            Exercise exercise = exercises.get(id);
            List<String> bound = ids;
            row.bind(exercise, index, ids.size());
            row.picture.setOnClickListener(v -> {
                if (current(bound) && exercise != null) enlarge(exercise);
            });
            drag.bind(row.grip, index, () -> current(bound), hit -> hit, to -> move(id, to));
            row.up.setOnClickListener(v -> {
                if (current(bound)) move(id, coach.selected.indexOf(id) - 1);
            });
            row.down.setOnClickListener(v -> {
                if (current(bound)) move(id, coach.selected.indexOf(id) + 1);
            });
            row.remove.setOnClickListener(v -> {
                if (!current(bound) || !coach.deselect(id)) return;
                refreshDraft();
                showDraftFeedback(null);
            });
            return row;
        }

        private boolean current(List<String> bound) {
            return list.getAdapter() == this && ids == bound && !coach.naming && !drag.active();
        }
    }

    private final class Workouts extends BaseAdapter {
        private final SavedRows rows = new SavedRows(coach);
        private final int count = coach.unreadable ? 0 : rows.size();

        @Override public int getCount() { return count; }
        @Override public SavedRows.Row getItem(int index) { return rows.at(index); }
        @Override public long getItemId(int index) { return index; }
        @Override public int getViewTypeCount() { return 2; }
        @Override public int getItemViewType(int index) { return getItem(index).isHeader() ? 0 : 1; }

        private boolean current() {
            return list.getAdapter() == this && rows.current(coach) && !drag.active();
        }

        @Override public View getView(int index, View recycled, ViewGroup parent) {
            SavedRows.Row row = getItem(index);
            String label = "workout " + (row.workoutIndex + 1) + ", " + row.workout.name;
            if (row.isHeader()) {
                WorkoutCard.Header card = recycled == null ? new WorkoutCard.Header(CoachActivity.this, ui)
                        : (WorkoutCard.Header) recycled;
                card.bind(row.workout.name, exerciseCount(row.workout.ids.size()), row.workout == coach.opened, label);
                card.summary.setOnClickListener(v -> {
                    if (!current()) return;
                    coach.open(row.workoutIndex);
                    render();
                    list.setSelectionFromTop(row.workoutIndex, 0);
                });
                card.preview.setOnClickListener(v -> {
                    if (!current()) return;
                    Coach.Change result = coach.copyToPreview(row);
                    if (result == Coach.Change.NEEDS_CHOICE) askPreview(coach.pendingPreview());
                    else if (applied(result)) showCopy();
                });
                card.delete.setOnClickListener(v -> { if (current()) askDelete(row); });
                bindReorder(card, row, label);
                return card;
            }
            WorkoutCard.Movement card = recycled == null
                    ? new WorkoutCard.Movement(CoachActivity.this, ui, illustrations) : (WorkoutCard.Movement) recycled;
            Exercise exercise = exercises.get(row.workout.ids.get(row.exerciseIndex));
            card.detail.bind(exercise, row.exerciseIndex + 1, v -> {
                if (current() && exercise != null) enlarge(exercise);
            });
            String name = exercise == null ? "unavailable exercise" : exercise.name;
            bindReorder(card, row, name + ", exercise " + (row.exerciseIndex + 1) + " in " + label);
            return card;
        }

        private void bindReorder(WorkoutCard card, SavedRows.Row row, String label) {
            bindMoves(card.grip, card.up, card.down, label, row.index(), row.count());
            drag.bind(card.grip, row.position, this::current, row::destination, to -> moveRow(row, to));
            card.up.setOnClickListener(v -> moveRow(row, row.index() - 1));
            card.down.setOnClickListener(v -> moveRow(row, row.index() + 1));
        }

        private void moveRow(SavedRows.Row row, int to) {
            if (!current()) return;
            Coach.Change result = coach.moveSaved(row, to);
            if (result == Coach.Change.APPLIED) {
                Workouts next = new Workouts();
                list.setAdapter(next);
                int position = row.isHeader() ? next.rows.header(to) : next.rows.header(row.workoutIndex) + 1 + to;
                list.setSelectionFromTop(position, 0);
            }
            String what = row.isHeader() ? row.workout.name : "Exercise";
            finishOrder(result, what + " moved to position " + (to + 1) + " of " + row.count());
        }
    }

    private void applyFeedback(Coach.SaveFeedback feedback, String move) {
        if (drag.active()) return;
        Coach.Change result = coach.applyFeedback(feedback);
        if (result == Coach.Change.APPLIED) {
            int position = list.getFirstVisiblePosition();
            int offset = list.getChildCount() == 0 ? 0 : list.getChildAt(0).getTop() - list.getPaddingTop();
            list.setAdapter(new Workouts());
            list.setSelectionFromTop(position, offset);
        }
        finishOrder(result, move);
    }

    private void finishOrder(Coach.Change result, String move) {
        if (result == Coach.Change.IGNORED) return;
        hideFeedback();
        Coach.SaveFeedback feedback = coach.feedback();
        if (feedback == null) {
            if (applied(result)) list.announceForAccessibility("Change undone.");
            return;
        }

        boolean saved = result == Coach.Change.APPLIED;
        showFeedback(feedback.message(), feedback.action(), saved ? "Undo last move" : "Retry saving changes",
                saved ? move : null, v -> applyFeedback(feedback, move), () -> coach.expireFeedback(feedback));
    }

    private void showDraftFeedback(String move) {
        hideFeedback();
        Coach.DraftUndo undo = coach.draftUndo();
        if (undo == null) return;
        showFeedback(undo.message(), "Undo", move == null ? "Undo exercise removal" : "Undo last move",
                move, v -> {
                    if (drag.active() || !coach.undoDraft(undo)) return;
                    hideFeedback();
                    refreshDraft();
                    list.announceForAccessibility("Change undone.");
                }, () -> coach.expireDraftUndo(undo));
    }

    private void showFeedback(String text, String action, String description, String move,
                              OnClickListener click, Runnable expire) {
        TextView message = ui.text(text, 15, PAPER, true);
        message.setPaddingRelative(ui.dp(4), 0, ui.dp(8), 0);
        feedbackBar.addView(message, ui.share());
        // A posted click on an old button must never pick up a newer listener.
        Button button = WorkoutCard.action(ui, action);
        button.setMinWidth(ui.dp(64));
        ui.surface(button, MINT, 14, 0);
        button.setContentDescription(description);
        button.setOnClickListener(click);
        feedbackBar.addView(button, WRAP_CONTENT, WRAP_CONTENT);
        feedbackBar.setVisibility(VISIBLE);
        // Announce the position and action together, even if the filtered list is empty and hidden.
        feedbackBar.announceForAccessibility((move == null ? "" : move + ". ") + text + ". " + action + " available.");
        feedbackTimeout = new Runnable() {
            @Override public void run() {
                if (feedbackTimeout != this) return;
                expire.run();
                hideFeedback();
            }
        };
        feedbackBar.postDelayed(feedbackTimeout, feedbackDuration());
    }

    private int feedbackDuration() {
        int normal = 2000;
        AccessibilityManager manager = getSystemService(AccessibilityManager.class);
        if (manager == null) return normal;
        if (Build.VERSION.SDK_INT >= 29) {
            return manager.getRecommendedTimeoutMillis(normal,
                    AccessibilityManager.FLAG_CONTENT_TEXT | AccessibilityManager.FLAG_CONTENT_CONTROLS);
        }
        return manager.isTouchExplorationEnabled() ? 10000 : normal;
    }

    private void hideFeedback() {
        if (feedbackTimeout != null) feedbackBar.removeCallbacks(feedbackTimeout);
        feedbackTimeout = null;
        feedbackBar.setVisibility(GONE);
        feedbackBar.removeAllViews();
    }

    private void showCopy() {
        keepDrafts();
        render();
        notice("Editing a copy. Saving creates a new workout.");
    }

    private void askPreview(Coach.PreviewRequest request) {
        hideFeedback();
        Workout incoming = request.row.workout;
        LinearLayout options = ui.box(VERTICAL, 20, 16);
        TextView title = ui.text("Back to preview", 20, INK, true);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        options.addView(title, ui.fill());
        options.addView(ui.text("Your draft has " + exerciseCount(coach.selected.size()) + ".\n“"
                + incoming.name + "” has " + exerciseCount(incoming.ids.size())
                + ".\nSaved workouts stay unchanged.", 16, INK, false), ui.fill());

        // Keep the explanations and all three actions reachable at large font sizes.
        ScrollView scroll = new ScrollView(this);
        scroll.addView(options, MATCH_PARENT, WRAP_CONTENT);
        AlertDialog prompt = new AlertDialog.Builder(this).setView(scroll)
                .setOnDismissListener(d -> request.cancel()).create();
        boolean full = coach.aside() != null;
        Button copy = previewOption(options, "Open a copy", full
                ? "You have two drafts. To make room, save one in Preview or deselect all its exercises."
                : "Set your draft aside and edit a copy. Tap Return to draft to switch back without losing edits.",
                v -> choosePreview(prompt, request, Coach.PreviewChoice.COPY));
        copy.setEnabled(!full);
        if (full) copy.setTextColor(MUTED);
        previewOption(options, "Combine",
                "Keep your draft’s name and order. Add missing exercises at the end in saved order.",
                v -> choosePreview(prompt, request, Coach.PreviewChoice.COMBINE));
        previewOption(options, "Cancel", "Stay here without changes.", v -> prompt.cancel());
        dialog = prompt;
        prompt.show();
    }

    private Button previewOption(LinearLayout options, String label, String help, OnClickListener action) {
        TextView description = ui.text(help, 15, MUTED, false);
        description.setPadding(0, ui.dp(16), 0, ui.dp(6));
        options.addView(description, ui.fill());
        Button button = WorkoutCard.action(ui, label);
        button.setOnClickListener(action);
        options.addView(button, ui.fill());
        return button;
    }

    private void choosePreview(AlertDialog prompt, Coach.PreviewRequest request, Coach.PreviewChoice choice) {
        if (!prompt.isShowing()) return;
        int before = coach.selected.size();
        Coach.Change result = request.choose(choice);
        prompt.dismiss();
        if (!applied(result)) return;
        if (choice == Coach.PreviewChoice.COPY) {
            showCopy();
        } else {
            render();
            keepDrafts();
            int added = coach.selected.size() - before;
            notice(added == 0 ? "All exercises are already in your draft." : "Added " + exerciseCount(added) + ".");
        }
    }

    private void askDelete(SavedRows.Row row) {
        if (!coach.requestDelete(row)) return;
        hideFeedback();
        dialog = new AlertDialog.Builder(this).setTitle("Delete workout?")
                .setMessage("Delete “" + row.workout.name + "” (workout " + (row.workoutIndex + 1)
                        + ") from this device? This can’t be undone.")
                .setNegativeButton("Cancel", (d, which) -> coach.cancelDelete())
                .setOnCancelListener(d -> coach.cancelDelete())
                .setPositiveButton("Delete", (d, which) -> {
                    if (!applied(coach.confirmDelete(row))) return;
                    render();
                    if (!coach.workouts.isEmpty()) list.setSelection(Math.min(row.position, list.getCount() - 1));
                }).show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(WorkoutCard.Header.RED);
    }

    private boolean applied(Coach.Change result) {
        switch (result) {
            case APPLIED:
                return true;
            case STALE:
                render();
                notice("Saved workouts changed. Review the refreshed list and try again.");
                break;
            case STORAGE_ERROR:
                if (coach.unreadable) render();
                else notice("Couldn’t save changes. Check free space and try again.");
                break;
            case UNAVAILABLE:
                notice("This workout has unavailable exercises. Your selection hasn’t changed.");
                break;
        }
        return false;
    }

    private void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private String exerciseCount(int n) { return n + (n == 1 ? " exercise" : " exercises"); }

    private void nameWorkout() {
        if (!coach.preview || !coach.canUseSelection() || coach.naming || drag.active()) return;
        coach.beginNaming();
        hideFeedback();
        LinearLayout fields = ui.box(VERTICAL, 24, 8);
        fields.addView(ui.text(exerciseCount(coach.selected.size()) + " in preview order", 15, MUTED, false));
        input = new EditText(this);
        input.setHint("Workout name");
        input.setImportantForAutofill(IMPORTANT_FOR_AUTOFILL_NO);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setSingleLine(true);
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(Workout.MAX_NAME)});
        input.setText(coach.name);
        input.setSelection(input.length());
        input.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence t,int start,int count,int after) {}
            @Override public void onTextChanged(CharSequence t,int start,int before,int count) {}
            @Override public void afterTextChanged(android.text.Editable t) {
                if (coach.naming) keepDrafts();
            }
        });
        fields.addView(input, ui.fill());
        dialog = new AlertDialog.Builder(this).setTitle("Name your workout").setView(fields)
                .setNegativeButton("Cancel", (d, which) -> cancelNaming())
                .setOnCancelListener(d -> cancelNaming())
                .setPositiveButton("Save", null).create();
        dialog.setOnShowListener(d -> {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> confirmSave());
            input.requestFocus();
        });
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        dialog.show();
    }

    private void cancelNaming() {
        coach.name = input.getText().toString();
        coach.cancelNaming();
        keepDrafts();
    }

    private void confirmSave() {
        coach.name = input.getText().toString();
        switch (coach.save()) {
            case SAVED:
                keepDrafts();
                dialog.dismiss();
                render();
                break;
            case NAME_REQUIRED:
                input.setError("Enter a workout name");
                break;
            case STORAGE_ERROR:
                input.setError(coach.unreadable ? "Can’t read existing workouts. Nothing was changed."
                        : "Couldn’t save on this device. Check free space and try again.");
                break;
            case EMPTY:
                input.setError("Deselect unavailable exercises before saving a copy. Your draft is unchanged.");
        }
    }

    private void enlarge(Exercise exercise) {
        FrameLayout visual = new FrameLayout(this);
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setContentDescription(exercise.name);
        visual.addView(image, MATCH_PARENT, MATCH_PARENT);
        TextView status = ui.text("", 15, MUTED, false);
        status.setGravity(Gravity.CENTER);
        visual.addView(status, MATCH_PARENT, MATCH_PARENT);
        int width = getResources().getDisplayMetrics().widthPixels;
        int height = getResources().getDisplayMetrics().heightPixels;
        illustrations.load(image, status, exercise.image, width, height);
        ScrollView scroll = new ScrollView(this);
        LinearLayout details = ui.box(VERTICAL, 12, 12);
        details.addView(ui.text(exercise.name, 20, INK, true), ui.fill());
        details.addView(visual, MATCH_PARENT, Math.min(width, height * 2 / 3));
        details.addView(ui.text("Equipment: " + exercise.equipment, 16, INK, false), ui.fill());
        TextView muscles = ui.text("Highlighted muscles: " + exercise.muscles, 16, MUTED, false);
        muscles.setPadding(0, ui.dp(8), 0, 0);
        details.addView(muscles, ui.fill());
        scroll.addView(details, MATCH_PARENT, WRAP_CONTENT);
        dialog = new AlertDialog.Builder(this).setView(scroll).setPositiveButton("Close", null)
                .setOnDismissListener(d -> illustrations.clear(image)).show();
        dialog.getWindow().setLayout(MATCH_PARENT, WRAP_CONTENT);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        rememberPosition();
        state.putInt("position", libraryPosition);
        state.putInt("offset", libraryOffset);
        state.putString("region", coach.region.key);
        state.putBoolean("preview", coach.preview);
        if ((coach.preview || coach.tab == WORKOUTS) && list.getChildCount() > 0) {
            state.putInt("listPosition", list.getFirstVisiblePosition());
            state.putInt("listOffset", list.getChildAt(0).getTop() - list.getPaddingTop());
        }
        state.putStringArrayList("selection", new ArrayList<>(coach.selected));
        Workout aside = coach.aside();
        if (aside != null) {
            state.putStringArrayList("aside", new ArrayList<>(aside.ids));
            state.putString("asideName", aside.name);
        }
        state.putBoolean("workouts", coach.tab == WORKOUTS);
        state.putInt("opened", coach.workouts.indexOf(coach.opened));
        if (coach.opened != null) {
            state.putString("openedName", coach.opened.name);
            state.putInt("openedOrder", coach.opened.ids.hashCode());
        }
        state.putBoolean("naming", coach.naming);
        state.putString("name", coach.naming ? input.getText().toString() : coach.name);
    }

    @Override public void onBackPressed() {
        if (drag.active()) drag.cancel();
        else if (coach.preview || coach.opened != null) closeSubview();
        else super.onBackPressed();
    }

    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        if (!artwork.result(request, result, data)) updater.result(request, result);
    }

    private void keepDrafts() {
        if (protectDrafts) return;
        try { drafts.save(coach, coach.naming ? input.getText().toString() : coach.name); }
        catch (IOException | SecurityException failed) { notice("Draft not backed up. Check device storage."); }
    }

    @Override protected void onPause() {
        keepDrafts();
        drag.cancel();
        coach.expireFeedback(coach.feedback());
        coach.expireDraftUndo(coach.draftUndo());
        hideFeedback();
        super.onPause();
    }

    @Override protected void onStart() {
        super.onStart();
        artwork.resume();
    }

    @Override protected void onStop() {
        artwork.stop();
        updater.stop();
        super.onStop();
    }

    @Override protected void onDestroy() {
        coach.cancelDelete();
        if (coach.pendingPreview() != null) coach.pendingPreview().cancel();
        artwork.close();
        updater.close();
        if (dialog != null) dialog.dismiss();
        illustrations.close();
        super.onDestroy();
    }
}
