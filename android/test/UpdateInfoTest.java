package io.github.linhui0813byte.gymcoach;

import java.util.Map;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

final class UpdateInfoTest {
    public static void main(String[] args) throws Exception {
        UpdateInfo info = new UpdateInfo(12345678901L);
        check(info.build.equals("Build 12345678901") && !info.library().contains("Revision"),
                "do not infer a revision from the package or unverified assets");
        info.display(make(17, Map.of(id(1), image(1))));
        check(info.library().equals("Revision 17 · 1 exercise"), "verified local count");
        info.display(make(23, Map.of(id(1), image(1), id(2), image(2))));
        check(info.library().equals("Revision 23 · 2 exercises") && info.build.equals("Build 12345678901"),
                "catalog refresh updates only the local library line");
        String noImage = payload(24, Map.of(id(1), image(1), id(2), image(2)))
                .replaceFirst("example:1:1\\t[^\\n]+?\\t1\\tback", "example:1:1\t-\t-\t0\t-\t1\tback");
        ResourceManifest offline = verify(sign(noImage));
        info.display(offline);
        check(offline.entries.size() == 1 && info.library().equals("Revision 24 · 2 exercises"),
                "count all movements even when an image is unavailable");
        System.out.println("Installed build and verified library changes stay independent");
    }
}
