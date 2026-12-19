package io.github.linhui0813byte.gymcoach;

import android.content.res.AssetManager;
import android.text.TextUtils;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

final class Exercise {
    final String name, equipment, shortEquipment, muscles, image, group;

    private Exercise(ResourceManifest.Asset row) {
        name = row.name; group = row.group; equipment = row.equipment;
        shortEquipment = Coach.Equipment.summary(equipment);
        muscles = row.muscles; image = row.id;
    }

    static Map<String, Exercise> from(ResourceManifest manifest) {
        Map<String, Exercise> result = new LinkedHashMap<>();
        for (ResourceManifest.Asset row : manifest.exercises) result.put(row.id, new Exercise(row));
        return result;
    }

    private Exercise(JSONObject entry) throws JSONException {
        name = entry.getString("name");
        // The exporter validates the primary path. Muscle highlights are display-only.
        JSONObject classification = entry.optJSONObject("classification");
        group = classification != null && name.equals(classification.optString("sourceName"))
                ? classification.optString("group") : null;
        equipment = entry.getString("equipment");
        shortEquipment = Coach.Equipment.summary(equipment);
        JSONArray highlights = entry.getJSONArray("muscles");
        ArrayList<String> labels = new ArrayList<>();
        for (int i = 0; i < highlights.length(); i++) labels.add(highlights.getString(i));
        muscles = TextUtils.join(", ", labels);
        String src = entry.getJSONObject("image").getString("src");
        if (!src.startsWith("/media/illustrations/") || src.contains("..") || name.trim().isEmpty()) {
            throw new JSONException("Invalid exercise");
        }
        image = entry.getString("sourceKey");
    }

    static Map<String, Exercise> read(AssetManager assets) throws IOException, JSONException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (InputStream in = assets.open("library.json")) {
            byte[] buffer = new byte[8192];
            int n;
            while ((n = in.read(buffer)) != -1) bytes.write(buffer, 0, n);
        }
        JSONObject library = new JSONObject(bytes.toString("UTF-8"));
        if (library.getInt("libraryVersion") != 1) throw new JSONException("Unknown library");
        JSONArray entries = library.getJSONArray("entries");
        Map<String, Exercise> result = new LinkedHashMap<>();
        for (int i = 0; i < entries.length(); i++) {
            JSONObject entry = entries.getJSONObject(i);
            String id = entry.getString("sourceKey");
            if (id.isEmpty() || result.put(id, new Exercise(entry)) != null) {
                throw new JSONException("Invalid exercise ID");
            }
        }
        return result;
    }
}
