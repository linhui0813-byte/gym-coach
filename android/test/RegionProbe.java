package io.github.linhui0813byte.gymcoach;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.Map;

/** Exercise the screen's offline model in the order supplied by the export. */
public final class RegionProbe {
    public static void main(String[] args) throws Exception {
        Map<String, String> groups = new LinkedHashMap<>();
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        String line;
        while ((line = input.readLine()) != null) {
            String[] fields = line.split("\t", -1);
            groups.put(fields[0], fields[1]);
        }
        WorkoutStore store = new WorkoutStore(Paths.get(args[0]));
        Coach coach = new Coach(groups.keySet(), groups::get, store);
        coach.toggle(coach.rows().get(0));
        for (Coach.Region region : Coach.Region.values()) {
            coach.filter(region);
            Coach restored = new Coach(groups.keySet(), groups::get, store);
            restored.restoreDraft(region.key, coach.selected, "", false);
            if (restored.region != region || !restored.rows().equals(coach.rows())
                    || restored.count(region) != coach.count(region) || !restored.selected.equals(coach.selected)) {
                throw new AssertionError("Restoring " + region + " changed the region, rows, count or draft");
            }
            System.out.println(coach.chip(region) + "\t" + String.join("\t", coach.rows()));
        }
    }
}
