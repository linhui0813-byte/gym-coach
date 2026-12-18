package io.github.linhui0813byte.gymcoach;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.Map;

/** Bridge the exported IDs, primary groups and descriptions to the same offline state used by the screen. */
public final class RegionProbe {
    public static void main(String[] args) throws Exception {
        Map<String, String> groups = new LinkedHashMap<>();
        Map<String, String> equipment = new LinkedHashMap<>();
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        String line;
        while ((line = input.readLine()) != null) {
            String[] fields = line.split("\t", -1);
            groups.put(fields[0], fields[1]);
            equipment.put(fields[0], fields[2]);
        }
        Coach coach = new Coach(groups.keySet(), groups::get, equipment::get, new WorkoutStore(Paths.get(args[0])));
        for (Coach.Region region : Coach.Region.values()) {
            coach.filter(region);
            System.out.println(coach.chip(region) + "\t" + String.join("\t", coach.rows()));
        }
        coach.filter(Coach.Region.ALL);
        for (Coach.Equipment option : coach.equipmentOptions()) {
            coach.filter(option);
            System.out.println(option.label + "\t" + String.join("\t", coach.rows()));
        }
    }
}
