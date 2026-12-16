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
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

import org.json.JSONException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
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
    private Button libraryTab, workoutsTab, save, back;
    private TextView heading, empty, count;
    private LinearLayout footer;
    private ListView list;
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
        coach = new Coach(new ArrayList<>(exercises.keySet()),
                new WorkoutStore(getNoBackupFilesDir().toPath().resolve("workouts.bin")));
        buildScreen();
        if (state != null) {
            for (String id : state.getStringArrayList("selection")) coach.toggle(id);
            coach.name = state.getString("name", "");
            libraryPosition = state.getInt("position");
            libraryOffset = state.getInt("offset");
            if (state.getBoolean("workouts")) {
                coach.show(WORKOUTS);
                int opened = state.getInt("opened", -1);
                if (opened >= 0 && opened < coach.workouts.size()) coach.open(opened);
            }
        }
        render();
        if (state != null && state.getBoolean("naming") && !coach.selected.isEmpty()) nameWorkout();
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
        LinearLayout brand = ui.box(HORIZONTAL, 18, 10);
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.coach);
        brand.addView(icon, ui.dp(34), ui.dp(34));
        TextView title = ui.text("Gym Coach", 23, INK, true);
        title.setPadding(ui.dp(10), 0, 0, 0);
        brand.addView(title, ui.share());
        Button updates = ui.button("Check for Updates", v -> updater.check());
        updates.setTextSize(13);
        updates.setMaxWidth(ui.dp(140));
        brand.addView(updates);
        screen.addView(brand, ui.fill());

        LinearLayout tabs = ui.box(HORIZONTAL, 16, 0);
        libraryTab = ui.button("Exercises Library", v -> navigate(LIBRARY_TAB));
        workoutsTab = ui.button("My Workouts", v -> navigate(WORKOUTS));
        tabs.addView(libraryTab, ui.share());
        tabs.addView(new View(this), ui.dp(6), 1);
        tabs.addView(workoutsTab, ui.share());
        screen.addView(tabs, ui.fill());

        LinearLayout header = ui.box(HORIZONTAL, 18, 8);
        back = ui.button("‹  Back", v -> navigate(WORKOUTS));
        header.addView(back);
        heading = ui.text("", 15, MUTED, true);
        if (Build.VERSION.SDK_INT >= 28) heading.setAccessibilityHeading(true);
        header.addView(heading, ui.share());
        screen.addView(header, ui.fill());

        FrameLayout body = new FrameLayout(this);
        list = new ListView(this);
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

        footer = ui.box(HORIZONTAL, 18, 10);
        footer.setBackgroundColor(PAPER);
        count = ui.text("", 16, INK, true);
        count.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        footer.addView(count, ui.share());
        save = ui.button("Save workout", v -> nameWorkout());
        footer.addView(save, ui.share());
        screen.addView(footer, ui.fill());
        setContentView(screen);
    }

    private void rememberPosition() {
        if (coach.tab == LIBRARY_TAB && list.getChildCount() > 0) {
            libraryPosition = list.getFirstVisiblePosition();
            libraryOffset = list.getChildAt(0).getTop() - list.getPaddingTop();
        }
    }

    private void navigate(Coach.Tab tab) {
        rememberPosition();
        coach.show(tab);
        render();
    }

    private void render() {
        boolean library = coach.tab == LIBRARY_TAB;
        boolean detail = coach.opened != null;
        libraryTab.setSelected(library);
        workoutsTab.setSelected(!library);
        ui.paint(libraryTab, library);
        ui.paint(workoutsTab, !library);
        back.setVisibility(detail ? VISIBLE : GONE);
        footer.setVisibility(library && !exercises.isEmpty() ? VISIBLE : GONE);
        heading.setPadding(detail ? ui.dp(12) : 0, ui.dp(3), 0, ui.dp(3));
        if (library || detail) {
            heading.setText(detail ? coach.opened.name : exercises.size() + " exercises  ·  A–Z");
            empty.setText("Exercise library unavailable.\nYour saved workouts are still on this device.");
            list.setAdapter(new Cards(coach.rows(), library));
            if (library) list.setSelectionFromTop(libraryPosition, libraryOffset);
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
        save.setEnabled(n != 0);
        ui.paint(save, n != 0);
        save.setAlpha(n == 0 ? 0.65f : 1f);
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
                coach.toggle(id);
                refreshSelection();
                notifyDataSetChanged();
            }, v -> enlarge(exercise));
            return card;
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
        state.putStringArrayList("selection", new ArrayList<>(coach.selected));
        state.putBoolean("workouts", coach.tab == WORKOUTS);
        state.putInt("opened", coach.workouts.indexOf(coach.opened));
        state.putBoolean("naming", coach.naming);
        state.putString("name", coach.naming ? input.getText().toString() : coach.name);
    }

    @Override public void onBackPressed() {
        if (coach.opened != null) navigate(WORKOUTS);
        else super.onBackPressed();
    }

    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        updater.result(request, result);
    }

    @Override protected void onStop() {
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
