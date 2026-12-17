package io.github.linhui0813byte.gymcoach;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.zip.CRC32;

final class Workout {
    static final int MAX_NAME = 80;
    final String name;
    final List<String> ids;

    Workout(String name, List<String> ids) {
        this.name = name;
        this.ids = Collections.unmodifiableList(new ArrayList<>(ids));
    }

    static String cleanName(String value) {
        int start = 0, end = value.length();
        while (start < end && space(value.charAt(start))) start++;
        while (end > start && space(value.charAt(end - 1))) end--;
        return value.substring(start, end);
    }

    private static boolean space(char c) {
        return Character.isWhitespace(c) || Character.isSpaceChar(c);
    }
}

/** One private versioned snapshot, replaced atomically after the staging file is synced. */
final class WorkoutStore {
    private static final int FORMAT = 0x47435701; // GCW, version 1
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private final Path file;

    WorkoutStore(Path file) { this.file = file; }

    private static void require(boolean condition) throws IOException {
        if (!condition) throw new IOException("Invalid workout snapshot");
    }

    List<Workout> read() throws IOException {
        byte[] bytes;
        try {
            require(Files.size(file) <= MAX_BYTES);
            bytes = Files.readAllBytes(file);
        } catch (NoSuchFileException absent) {
            return Collections.emptyList();
        }
        require(bytes.length >= 12);
        CRC32 checksum = new CRC32();
        checksum.update(bytes, 0, bytes.length - 4);
        DataInputStream in = new DataInputStream(new ByteArrayInputStream(bytes));
        require(in.readInt() == FORMAT);
        int count = in.readInt();
        require(count >= 0 && count <= 10000);
        List<Workout> saved = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            String name = in.readUTF();
            require(!name.isEmpty() && name.length() <= Workout.MAX_NAME && name.equals(Workout.cleanName(name)));
            int size = in.readInt();
            require(size > 0 && size <= 1000);
            List<String> ids = new ArrayList<>();
            for (int j = 0; j < size; j++) {
                String id = in.readUTF();
                require(!id.isEmpty());
                ids.add(id);
            }
            require(new HashSet<>(ids).size() == ids.size());
            saved.add(new Workout(name, ids));
        }
        require(in.readInt() == (int) checksum.getValue() && in.read() == -1);
        return saved;
    }

    // Version 1 has no record IDs. Compare every ordered field, including unavailable IDs.
    boolean matches(List<Workout> expected) throws IOException {
        List<Workout> actual = read();
        if (actual.size() != expected.size()) return false;
        for (int i = 0; i < expected.size(); i++) {
            Workout a = actual.get(i), b = expected.get(i);
            if (!a.name.equals(b.name) || !a.ids.equals(b.ids)) return false;
        }
        return true;
    }

    void write(List<Workout> workouts) throws IOException {
        require(workouts.size() <= 10000);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        DataOutputStream out = new DataOutputStream(bytes);
        out.writeInt(FORMAT);
        out.writeInt(workouts.size());
        for (Workout workout : workouts) {
            out.writeUTF(workout.name);
            out.writeInt(workout.ids.size());
            for (String id : workout.ids) out.writeUTF(id);
        }
        CRC32 checksum = new CRC32();
        checksum.update(bytes.toByteArray());
        out.writeInt((int) checksum.getValue());
        require(bytes.size() <= MAX_BYTES);

        Path temp = file.resolveSibling(file.getFileName() + ".new");
        try (FileOutputStream stream = new FileOutputStream(temp.toFile())) {
            bytes.writeTo(stream);
            stream.getFD().sync();
        }
        Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }
}
