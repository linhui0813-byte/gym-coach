package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.CRC32;

/** Separate from saved workouts. Android can discard Bundle state when installing an APK. */
final class DraftStore {
    private static final int VERSION = 0x47434401;
    private final Path file;
    DraftStore(Path file) { this.file = file; }

    private static Workout read(DataInputStream in) throws IOException {
        String name = in.readUTF();
        int count = in.readInt();
        if (count < 0 || count > 1000) throw new IOException();
        List<String> ids = new ArrayList<>();
        for (int n=0;n<count;n++) ids.add(in.readUTF());
        return new Workout(name,ids);
    }
    private static void write(DataOutputStream out, String name, List<String> ids) throws IOException {
        out.writeUTF(name); out.writeInt(ids.size());
        for (String id : ids) out.writeUTF(id);
    }
    void restore(Coach coach) throws IOException {
        if (!Files.exists(file)) return;
        if (Files.size(file)>1024*1024) throw new IOException();
        byte[] bytes=Files.readAllBytes(file);
        DataInputStream in=new DataInputStream(new ByteArrayInputStream(bytes));
        if (in.readInt()!=VERSION) throw new IOException();
        String region=in.readUTF(); boolean preview=in.readBoolean();
        Workout current=read(in), aside=read(in);
        CRC32 crc=new CRC32(); crc.update(bytes,0,bytes.length-4);
        if (in.readInt()!=(int)crc.getValue() || in.read()!=-1) throw new IOException();
        coach.restoreDraft(region,current.ids,current.name,preview);
        coach.restoreAside(aside.ids,aside.name);
    }
    void save(Coach coach, String name) throws IOException {
        Workout aside=coach.aside();
        if (coach.selected.isEmpty() && aside==null && name.isEmpty()) {
            Files.deleteIfExists(file); return;
        }
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        DataOutputStream out=new DataOutputStream(bytes);
        out.writeInt(VERSION); out.writeUTF(coach.region.key); out.writeBoolean(coach.preview);
        write(out,name,coach.selected);
        write(out,aside == null ? "" : aside.name,aside == null ? Collections.emptyList() : aside.ids);
        CRC32 crc=new CRC32(); crc.update(bytes.toByteArray()); out.writeInt((int)crc.getValue());
        Path temp=file.resolveSibling(file.getFileName()+".new");
        try (FileOutputStream stream=new FileOutputStream(temp.toFile())) {
            bytes.writeTo(stream); stream.getFD().sync();
        }
        Files.move(temp,file,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
    }
}
