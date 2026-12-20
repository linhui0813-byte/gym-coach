package io.github.linhui0813byte.gymcoach;

import java.nio.file.Paths;

/** run.sh starts a separate JVM for each event, sharing only the durable deadline. */
final class PolicyRestart {
    public static void main(String[] args) throws Exception {
        CatalogPolicy policy = new CatalogPolicy(Paths.get(args[0]));
        long now = Long.parseLong(args[1]);
        boolean entered = policy.begin(now, !args[2].equals("offline"));
        if (entered != Boolean.parseBoolean(args[3])) throw new AssertionError("unexpected request at " + now);
        if (entered && !args[2].equals("abandon")) policy.finish(now,args[2].equals("success"));
    }
}
