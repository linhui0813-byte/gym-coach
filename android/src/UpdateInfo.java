package io.github.linhui0813byte.gymcoach;

/** The package stays installed while verified exercise metadata can change in place. */
final class UpdateInfo {
    final String build;
    private String library = "Local revision unavailable";

    UpdateInfo(long code) {
        build = code > 0 ? "Build " + code : "Installed build unavailable";
    }

    void display(ResourceManifest local) {
        int count = local.exercises.size();
        library = "Revision " + local.version + " · " + count + (count == 1 ? " exercise" : " exercises");
    }

    String library() { return library; }
}
