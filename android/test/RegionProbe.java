package io.github.linhui0813byte.gymcoach;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.Map;

/** Bridge the exported ID/group pairs to the same offline state used by the screen. */
public final class RegionProbe {
    public static void main(String[] args) throws Exception {
        Map<String, String> groups = new LinkedHashMap<>();
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        String line;
        while ((line = input.readLine()) != null) {
            String[] fields = line.split("\t", -1);
            groups.put(fields[0], fields[1]);
        }
        Coach coach = new Coach(groups.keySet(), groups::get, new WorkoutStore(Paths.get(args[0])));
        for (Coach.Region region : Coach.Region.values()) {
            coach.filter(region);
            System.out.println(coach.chip(region) + "\t" + String.join("\t", coach.rows()));
        }
    }
}
