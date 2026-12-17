package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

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
    private final Updater updater = new Updater(this);
    private Views ui;
    private Illustrations illustrations;
    private Map<String, Exercise> exercises;
    private Coach coach;
    private Button libraryTab, workoutsTab, preview, save, back;
    private TextView heading, reorderHint, empty, count;
    private HorizontalScrollView filters;
    private final EnumMap<Coach.Region, Button> chips = new EnumMap<>(Coach.Region.class);
    private LinearLayout footer;
    private ListView list;
    private PreviewDrag drag;
    private EditText input;
    private AlertDialog dialog;
    private int libraryPosition, libraryOffset;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ui = new Views(this);
        illustrations = new Illustrations(getAssets());
        try {
            exercises = Exercise.read(getAssets());
        } catch (IOException | JSONException invalid) {
            exercises = Collections.emptyMap();
        }
        coach = new Coach(exercises.keySet(), id -> exercises.get(id).group,
                new WorkoutStore(getNoBackupFilesDir().toPath().resolve("workouts.bin")));
        buildScreen();
        if (state != null) {
            coach.restoreDraft(state.getString("region"), state.getStringArrayList("selection"),
                    state.getString("name", ""), state.getBoolean("preview"));
            libraryPosition = state.getInt("position");
            libraryOffset = state.getInt("offset");
            if (state.getBoolean("workouts")) {
                coach.show(WORKOUTS);
                int opened = state.getInt("opened", -1);
                if (opened >= 0 && opened < coach.workouts.size()) coach.open(opened);
            }
        }
        render();
        if (state != null && coach.preview) {
            list.setSelectionFromTop(state.getInt("previewPosition"), state.getInt("previewOffset"));
        }
        if (state != null && state.getBoolean("naming")) nameWorkout();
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
        Button updates = ui.button("Check for Updates", v -> updater.check());
        updates.setTextSize(13);
        updates.setMaxWidth(ui.dp(140));
        boolean shortScreen = getResources().getConfiguration().screenHeightDp < 480;
        if (!shortScreen) {
            LinearLayout brand = ui.box(HORIZONTAL, 18, 10);
            ImageView icon = new ImageView(this);
            icon.setImageResource(R.drawable.coach);
            brand.addView(icon, ui.dp(34), ui.dp(34));
            TextView title = ui.text("Gym Coach", 23, INK, true);
            title.setPadding(ui.dp(10), 0, 0, 0);
            brand.addView(title, ui.share());
            brand.addView(updates);
            screen.addView(brand, ui.fill());
        }
        LinearLayout tabs = ui.box(HORIZONTAL, 16, 0);
        libraryTab = ui.button("Exercises Library", v -> navigate(LIBRARY_TAB));
        workoutsTab = ui.button("My Workouts", v -> navigate(WORKOUTS));
        tabs.addView(libraryTab, ui.share());
        tabs.addView(new View(this), ui.dp(6), 1);
        tabs.addView(workoutsTab, ui.share());
        if (shortScreen) {
            ui.surface(updates, PAPER, 14, 0);
            tabs.addView(new View(this), ui.dp(6), 1);
            tabs.addView(updates);
        }
        screen.addView(tabs, ui.fill());

        LinearLayout header = ui.box(HORIZONTAL, 18, shortScreen ? 2 : 8);
        back = ui.button("‹  Back", v -> closeSubview());
        header.addView(back);
        LinearLayout labels = ui.box(VERTICAL, 0, 0);
        heading = ui.text("", 15, MUTED, true);
        if (Build.VERSION.SDK_INT >= 28) heading.setAccessibilityHeading(true);
        labels.addView(heading, ui.fill());
        reorderHint = ui.text("Drag a grip or use the move buttons.", 13, MUTED, false);
        reorderHint.setPadding(ui.dp(12), 0, 0, 0);
        labels.addView(reorderHint, ui.fill());
        header.addView(labels, ui.share());
        screen.addView(header, ui.fill());

        filters = new HorizontalScrollView(this);
        LinearLayout regions = ui.box(HORIZONTAL, 16, 0);
        for (Coach.Region region : Coach.Region.values()) {
            Button chip = ui.button(coach.chip(region), v -> chooseRegion(region));
            chip.setSingleLine();
            chip.setPadding(ui.dp(14), 0, ui.dp(14), 0);
            chips.put(region, chip);
            if (regions.getChildCount() > 0) regions.addView(new View(this), ui.dp(6), 1);
            regions.addView(chip);
        }
        filters.addView(regions);
        filters.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> revealRegion());
        screen.addView(filters, ui.fill());

        FrameLayout body = new FrameLayout(this);
        list = new ListView(this);
        drag = new PreviewDrag(list, ui, this::move);
        list.setItemsCanFocus(true);
        list.setDivider(new ColorDrawable(0x00000000));
        list.setDividerHeight(ui.dp(12));
        list.setSelector(new ColorDrawable(0x00000000));
        list.setPadding(ui.dp(16), ui.dp(4), ui.dp(16), ui.dp(16));
        list.setClipToPadding(false);
        body.addView(list, MATCH_PARENT, MATCH_PARENT);
        empty = ui.text("", 18, MUTED, false);
        empty.setPadding(ui.dp(28), 0, ui.dp(28), 0);
        empty.setGravity(Gravity.CENTER);
        empty.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        body.addView(empty, MATCH_PARENT, MATCH_PARENT);
        list.setEmptyView(empty);
        screen.addView(body, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));

        footer = ui.box(HORIZONTAL, 12, shortScreen ? 4 : 10);
        footer.setBackgroundColor(PAPER);
        count = ui.text("", 16, INK, true);
        count.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        footer.addView(count, ui.share());
        preview = ui.button("Preview", v -> {
            if (!coach.browsing() || !coach.canUseSelection()) return;
            rememberPosition();
            coach.openPreview();
            render();
        });
        footer.addView(preview, ui.share());
        save = ui.button("Save workout", v -> nameWorkout());
        LinearLayout.LayoutParams saveSize = new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.35f);
        saveSize.setMarginStart(ui.dp(6));
        footer.addView(save, saveSize);
        screen.addView(footer, ui.fill());
        setContentView(screen);
    }

    private void chooseRegion(Coach.Region region) {
        if (!coach.browsing() || coach.region == region) return;
        coach.filter(region);
        libraryPosition = libraryOffset = 0;
        render();
    }

    private void showFilters(boolean visible) {
        filters.setVisibility(visible ? VISIBLE : GONE);
        if (!visible) return;
        chips.forEach((region, chip) -> {
            chip.setSelected(region == coach.region);
            ui.paint(chip, region == coach.region);
        });
        revealRegion();
    }

    private void revealRegion() {
        Button active = chips.get(coach.region);
        int margin = ui.dp(16);
        int left = active.getLeft() - margin;
        int right = active.getRight() + margin - filters.getWidth();
        filters.scrollTo(Math.max(right, Math.min(left, filters.getScrollX())), 0);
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
        if (coach.back()) render();
    }

    private void render() {
        drag.cancel();
        boolean library = coach.tab == LIBRARY_TAB;
        boolean detail = coach.opened != null;
        libraryTab.setSelected(library);
        workoutsTab.setSelected(!library);
        ui.paint(libraryTab, library);
        ui.paint(workoutsTab, !library);
        back.setVisibility(detail || coach.preview ? VISIBLE : GONE);
        back.setText(coach.preview ? "Close" : "‹  Back");
        reorderHint.setVisibility(GONE);
        showFilters(coach.browsing() && coach.available());
        footer.setVisibility(library && coach.available() ? VISIBLE : GONE);
        preview.setVisibility(coach.browsing() ? VISIBLE : GONE);
        heading.setPadding(detail || coach.preview ? ui.dp(12) : 0, ui.dp(3), 0, ui.dp(3));
        if (coach.preview) {
            list.setAdapter(new Preview());
            refreshSelection();
        } else if (library || detail) {
            heading.setText(detail ? coach.opened.name : coach.available()
                    ? "Body region" : "Exercises Library");
            empty.setText(coach.available() ? "No exercises in this region yet."
                    : "Exercise library unavailable.\nYour saved workouts are still on this device.");
            list.setAdapter(new Cards(coach.rows(), library));
            if (library && !coach.rows().isEmpty()) {
                list.setSelectionFromTop(Math.min(libraryPosition, coach.rows().size() - 1), libraryOffset);
            }
            refreshSelection();
        } else {
            heading.setText("Saved on this device");
            empty.setText(coach.unreadable
                    ? "Can’t read saved workouts. Your data has been left untouched."
                    : "No workouts yet\n\nSelect exercises in the library, then tap Save workout.");
            list.setAdapter(new Workouts());
        }
    }

    private void refreshSelection() {
        int n = coach.selected.size();
        count.setText(n + " selected");
        if (coach.preview) {
            heading.setText("Selected exercises (" + n + ")");
            reorderHint.setVisibility(n > 1 ? VISIBLE : GONE);
        }
        boolean enabled = coach.canUseSelection();
        preview.setEnabled(enabled);
        preview.setAlpha(enabled ? 1f : 0.65f);
        save.setEnabled(enabled);
        ui.paint(save, enabled);
        save.setAlpha(enabled ? 1f : 0.65f);
    }

    private final class Cards extends BaseAdapter {
        final List<String> ids;
        final boolean library;
        Cards(List<String> ids, boolean library) { this.ids = ids; this.library = library; }
        @Override public int getCount() { return ids.size(); }
        @Override public String getItem(int index) { return ids.get(index); }
        @Override public long getItemId(int index) { return index; }
        @Override public View getView(int index, View recycled, ViewGroup parent) {
            ExerciseCard card = recycled == null
                    ? new ExerciseCard(CoachActivity.this, ui, illustrations) : (ExerciseCard) recycled;
            String id = getItem(index);
            Exercise exercise = exercises.get(id);
            int number = library ? coach.selected.indexOf(id) + 1 : index + 1;
            card.bind(exercise, number, library, v -> {
                if (list.getAdapter() != this) return;
                coach.toggle(id);
                refreshSelection();
                notifyDataSetChanged();
            }, v -> { if (list.getAdapter() == this) enlarge(exercise); });
            return card;
        }
    }

    private void move(String id, int destination) {
        if (!(list.getAdapter() instanceof Preview) || !coach.move(id, destination)) return;
        View target = list.getChildAt(destination - list.getFirstVisiblePosition());
        int offset = target == null ? 0 : Math.max(0, Math.min(target.getTop() - list.getPaddingTop(),
                list.getHeight() - list.getPaddingTop() - list.getPaddingBottom() - target.getHeight()));
        ((Preview) list.getAdapter()).refresh();
        list.setSelectionFromTop(destination, offset);
        list.announceForAccessibility(exercises.get(id).name + " moved to position " + (destination + 1)
                + " of " + coach.selected.size());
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
        // Preview only moves or removes items, so the original ordinal stays unique.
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
                if (current(bound)) enlarge(exercise);
            });
            row.grip.setOnTouchListener((v, event) -> current(bound) && drag.touch(v, event, id));
            row.up.setOnClickListener(v -> {
                if (current(bound)) move(id, coach.selected.indexOf(id) - 1);
            });
            row.down.setOnClickListener(v -> {
                if (current(bound)) move(id, coach.selected.indexOf(id) + 1);
            });
            row.remove.setOnClickListener(v -> {
                if (!current(bound)) return;
                coach.deselect(id);
                if (coach.preview) refresh();
                else render();
            });
            return row;
        }

        private boolean current(List<String> bound) {
            return list.getAdapter() == this && ids == bound && !coach.naming && !drag.active();
        }
    }

    private final class Workouts extends BaseAdapter {
        @Override public int getCount() { return coach.unreadable ? 0 : coach.workouts.size(); }
        @Override public Workout getItem(int index) { return coach.workouts.get(index); }
        @Override public long getItemId(int index) { return index; }
        @Override public View getView(int index, View recycled, ViewGroup parent) {
            LinearLayout row = (LinearLayout) recycled;
            if (row == null) {
                row = ui.box(HORIZONTAL, 18, 18);
                ui.surface(row, PAPER, 18, 0);
                LinearLayout labels = ui.box(VERTICAL, 0, 0);
                labels.addView(ui.text("", 20, INK, true), ui.fill());
                labels.addView(ui.text("", 15, MUTED, false), ui.fill());
                row.addView(labels, ui.share());
                row.addView(ui.text("›", 28, GREEN, true));
                row.setFocusable(true);
            }
            Workout workout = getItem(index);
            LinearLayout labels = (LinearLayout) row.getChildAt(0);
            ((TextView) labels.getChildAt(0)).setText(workout.name);
            String size = exerciseCount(workout.ids.size());
            ((TextView) labels.getChildAt(1)).setText(size);
            row.setContentDescription("Open " + workout.name + ", " + size);
            row.setOnClickListener(v -> { coach.open(index); render(); });
            return row;
        }
    }

    private String exerciseCount(int n) { return n + (n == 1 ? " exercise" : " exercises"); }

    private void nameWorkout() {
        if (!coach.canUseSelection() || coach.naming || drag.active()) return;
        coach.beginNaming();
        rememberPosition();
        LinearLayout fields = ui.box(VERTICAL, 24, 8);
        fields.addView(ui.text(exerciseCount(coach.selected.size()) + " in selection order", 15, MUTED, false));
        input = new EditText(this);
        input.setHint("Workout name");
        input.setImportantForAutofill(IMPORTANT_FOR_AUTOFILL_NO);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setSingleLine(true);
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(Workout.MAX_NAME)});
        input.setText(coach.name);
        input.setSelection(input.length());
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
    }

    private void confirmSave() {
        coach.name = input.getText().toString();
        switch (coach.save()) {
            case SAVED:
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
                input.setError("Select at least one available exercise");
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
        dialog = new AlertDialog.Builder(this).setTitle(exercise.name)
                .setMessage("Highlighted muscles: " + exercise.muscles)
                .setView(visual).setPositiveButton("Close", null)
                .setOnDismissListener(d -> illustrations.clear(image)).show();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        rememberPosition();
        state.putInt("position", libraryPosition);
        state.putInt("offset", libraryOffset);
        state.putString("region", coach.region.key);
        state.putBoolean("preview", coach.preview);
        if (coach.preview && list.getChildCount() > 0) {
            state.putInt("previewPosition", list.getFirstVisiblePosition());
            state.putInt("previewOffset", list.getChildAt(0).getTop() - list.getPaddingTop());
        }
        state.putStringArrayList("selection", new ArrayList<>(coach.selected));
        state.putBoolean("workouts", coach.tab == WORKOUTS);
        state.putInt("opened", coach.workouts.indexOf(coach.opened));
        state.putBoolean("naming", coach.naming);
        state.putString("name", coach.naming ? input.getText().toString() : coach.name);
    }

    @Override public void onBackPressed() {
        if (coach.preview || coach.opened != null) closeSubview();
        else super.onBackPressed();
    }

    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        updater.result(request, result);
    }

    @Override protected void onStop() {
        drag.cancel();
        updater.stop();
        super.onStop();
    }

    @Override protected void onDestroy() {
        updater.close();
        if (dialog != null) dialog.dismiss();
        illustrations.close();
        super.onDestroy();
    }
}
