package Common;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.jetbrains.annotations.NotNull;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;

import java.nio.file.FileVisitOption;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.*;
import java.util.function.Predicate;

/**
 * File helpers shared by the Engine and Player packages.
 *
 * <ul>
 *   <li>{@link #install} copies a file into a folder safely (temp file + rename).</li>
 *   <li>{@link #writeAtomically}, {@link #writeString}, {@link #writeJson} do the same for generated content.</li>
 *   <li>{@link #readJson} loads a JSON object back.</li>
 *   <li>{@link #findFiles} lists candidate files within a depth limit, shallowest first.</li>
 * </ul>
 */
public final class FilesManagementUtils {

    private static final Gson PRETTY_GSON = new GsonBuilder().setPrettyPrinting().create();

    /** Writes content into the temp file it is given. The utils then rename it into place. */
    @FunctionalInterface
    public interface TempFileWriter {
        void write(@NotNull Path tempFile) throws IOException;
    }

    private FilesManagementUtils() {}

    // ------------------------------------------------------------------ installing

    /** Safely copies source into dir, keeping its file name. */
    @NotNull
    public static Path install(@NotNull Path source, @NotNull Path dir) throws IOException {
        requireRegularFile(source);

        Path fileName = source.getFileName();
        if (fileName == null) {
            throw new IllegalArgumentException("Invalid source file name: " + source);
        }
        return install(source, dir, fileName.toString());
    }

    /** Safely copies source into dir under a different file name (e.g. "<playerId>.png"). */
    @NotNull
    public static Path install(@NotNull Path source, @NotNull Path dir, @NotNull String targetFileName)
            throws IOException {
        requireRegularFile(source);
        requirePlainFileName(targetFileName);

        return writeAtomically(dir.resolve(targetFileName),
                temp -> Files.copy(source, temp, StandardCopyOption.REPLACE_EXISTING));
    }

    // ------------------------------------------------------------------ atomic writing

    /**
     * Lets the writer fill a temp file next to target, then renames it onto target.
     * A crash half way never leaves a partial target; the temp file is always cleaned up.
     */
    @NotNull
    public static Path writeAtomically(@NotNull Path target, @NotNull TempFileWriter writer) throws IOException {
        Path absTarget = target.toAbsolutePath();
        Path dir = absTarget.getParent();
        Path name = absTarget.getFileName();
        if (dir == null || name == null) {
            throw new IllegalArgumentException("Invalid target path: " + target);
        }

        Files.createDirectories(dir);

        // Same directory as the target, which guarantees the same file store for an atomic move
        Path tempPath = dir.resolve(name + ".tmp");

        try {
            writer.write(tempPath);
            moveAtomically(tempPath, absTarget);
            return target;
        } finally {
            try {
                Files.deleteIfExists(tempPath);
            } catch (IOException ignored) {}
        }
    }

    /** Atomically writes text (UTF-8) to target. */
    @NotNull
    public static Path writeString(@NotNull Path target, @NotNull String content) throws IOException {
        return writeAtomically(target, temp -> Files.writeString(temp, content, StandardCharsets.UTF_8));
    }

    /** Atomically writes pretty-printed JSON to target. */
    @NotNull
    public static Path writeJson(@NotNull Path target, @NotNull JsonElement json) throws IOException {
        return writeString(target, PRETTY_GSON.toJson(json));
    }

    /** Reads a JSON object from a file. Anything that is not valid JSON object text is an IOException. */
    @NotNull
    public static JsonObject readJson(@NotNull Path file) throws IOException {
        try {
            return JsonParser.parseString(Files.readString(file, StandardCharsets.UTF_8)).getAsJsonObject();
        } catch (RuntimeException e) {   // JsonParseException, IllegalStateException (not an object)
            throw new IOException("Not a valid JSON object: " + file, e);
        }
    }

    private static void moveAtomically(Path from, Path to) throws IOException {
        try {
            Files.move(from, to, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } catch (AtomicMoveNotSupportedException e) {
            // Fallback if the filesystem doesn't support atomic moves
            Files.move(from, to, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    // ------------------------------------------------------------------ searching

    /**
     * Regular files within maxDepth levels of known that pass the filter, shallowest first.
     * Nothing is opened or launched. If known is a file, its parent folder is searched.
     *
     * <p>maxDepth 2 means: directly in the folder, or inside one subfolder.
     */
    @NotNull
    public static List<Path> findFiles(@NotNull Path known, int maxDepth, @NotNull Predicate<Path> filter) {
        List<Path> hits = new ArrayList<>();

        Path root = Files.isRegularFile(known) ? known.toAbsolutePath().getParent() : known;
        if (root == null || !Files.isDirectory(root)) return hits;

        try {
            Files.walkFileTree(root, EnumSet.noneOf(FileVisitOption.class), maxDepth,
                    new SimpleFileVisitor<Path>() {
                        @NotNull
                        @Override
                        public FileVisitResult visitFile(@NotNull Path file, @NotNull BasicFileAttributes attrs) {
                            if (Files.isRegularFile(file) && filter.test(file)) {
                                hits.add(file.toAbsolutePath().normalize());
                            }
                            return FileVisitResult.CONTINUE;
                        }

                        @NotNull
                        @Override
                        public FileVisitResult visitFileFailed(@NotNull Path file, IOException e) {
                            return FileVisitResult.CONTINUE;   // permission denied etc.
                        }
                    });
        } catch (IOException ignored) {
            // unreadable folder: use whatever was found so far
        }

        hits.sort(Comparator.comparingInt(Path::getNameCount).thenComparing(Comparator.naturalOrder()));
        return hits;
    }

    // ------------------------------------------------------------------ folders

    private static final int MAX_FILE_NAME_LENGTH = 64;

    /**
     * Turns any text (e.g. a player name) into something safe to use as a file or folder name on
     * Windows, macOS and Linux: illegal characters become "_", trailing dots/spaces are removed,
     * the length is capped and Windows reserved names (CON, NUL, ...) are prefixed with "_".
     *
     * @param fallback used when nothing usable is left (empty name, only dots, ...)
     */
    @NotNull
    public static String toSafeFileName(String name, @NotNull String fallback) {
        String s = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (s.length() > MAX_FILE_NAME_LENGTH) s = s.substring(0, MAX_FILE_NAME_LENGTH);
        s = s.replaceAll("[. ]+$", "");   // Windows silently drops these, which would change the name

        if (s.isEmpty()) s = fallback;
        if (s.split("\\.", -1)[0].matches("(?i)con|prn|aux|nul|com[1-9]|lpt[1-9]")) s = "_" + s;
        return s;
    }

    /** Renames/moves a directory (with everything in it), atomically when the filesystem allows. */
    public static void moveDirectory(@NotNull Path from, @NotNull Path to) throws IOException {
        Path parent = to.toAbsolutePath().getParent();
        if (parent != null) Files.createDirectories(parent);

        try {
            Files.move(from, to, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(from, to);
        }
    }

    /** Deletes a directory and everything in it. Symbolic links are deleted, never followed. */
    public static void deleteRecursively(@NotNull Path dir) throws IOException {
        if (!Files.exists(dir, LinkOption.NOFOLLOW_LINKS)) return;

        Files.walkFileTree(dir, new SimpleFileVisitor<Path>() {
            @NotNull
            @Override
            public FileVisitResult visitFile(@NotNull Path file, @NotNull BasicFileAttributes attrs)
                    throws IOException {
                Files.delete(file);
                return FileVisitResult.CONTINUE;
            }

            @NotNull
            @Override
            public FileVisitResult postVisitDirectory(@NotNull Path d, IOException e) throws IOException {
                if (e != null) throw e;
                Files.delete(d);
                return FileVisitResult.CONTINUE;
            }
        });
    }

    // ------------------------------------------------------------------ small helpers

    /** Lower-case extension including the dot (".png"), or "" if there is none. */
    @NotNull
    public static String extensionOf(@NotNull Path file) {
        Path fileName = file.getFileName();
        if (fileName == null) return "";
        String name = fileName.toString();
        int dot = name.lastIndexOf('.');
        return dot <= 0 ? "" : name.substring(dot).toLowerCase(Locale.ROOT);
    }

    private static void requireRegularFile(Path source) {
        if (!Files.isRegularFile(source)) {
            throw new IllegalArgumentException("Source must be a valid file: " + source);
        }
    }

    private static void requirePlainFileName(String name) {
        Path p = Path.of(name);
        if (p.getNameCount() != 1 || p.isAbsolute() || name.equals("..") || name.equals(".")) {
            throw new IllegalArgumentException("Not a plain file name: " + name);
        }
    }

    /**
     * Safely copies a whole folder into dir as a new subfolder (named after the source folder).
     * Copies into a temp folder first and renames it when complete, so a crash never leaves a
     * half-installed engine. Refuses to overwrite an existing subfolder.
     */
    @NotNull
    public static Path installDirectory(@NotNull Path sourceDir, @NotNull Path dir,
                                        int maxFiles, long maxBytes) throws IOException {
        if (!Files.isDirectory(sourceDir)) {
            throw new IllegalArgumentException("Source must be a valid folder: " + sourceDir);
        }
        Path srcName = sourceDir.toAbsolutePath().getFileName();
        if (srcName == null) throw new IllegalArgumentException("Choose a folder, not a drive root: " + sourceDir);

        Path target = dir.resolve(toSafeFileName(srcName.toString(), "engine")).toAbsolutePath();
        if (Files.exists(target)) throw new IOException("An engine folder named \"" + target.getFileName() + "\" is already installed");

        Files.createDirectories(dir);
        Path temp = dir.toAbsolutePath().resolve(target.getFileName() + ".tmp");
        deleteRecursively(temp);   // leftover from an earlier crash

        try {
            copyTree(sourceDir.toAbsolutePath(), temp, maxFiles, maxBytes);
            moveDirectory(temp, target);
            return target;
        } finally {
            deleteRecursively(temp);   // no-op after a successful move
        }
    }

    private static void copyTree(Path from, Path to, int maxFiles, long maxBytes) throws IOException {
        int[] files = {0};
        long[] bytes = {0};
        // symbolic links are not followed, so a link can't pull in files from elsewhere
        Files.walkFileTree(from, EnumSet.noneOf(FileVisitOption.class), Integer.MAX_VALUE,
                new SimpleFileVisitor<Path>() {
                    @NotNull @Override
                    public FileVisitResult preVisitDirectory(@NotNull Path d, @NotNull BasicFileAttributes a) throws IOException {
                        Files.createDirectories(to.resolve(from.relativize(d).toString()));
                        return FileVisitResult.CONTINUE;
                    }
                    @NotNull @Override
                    public FileVisitResult visitFile(@NotNull Path f, @NotNull BasicFileAttributes a) throws IOException {
                        if (a.isSymbolicLink() || !a.isRegularFile()) return FileVisitResult.CONTINUE;
                        if (++files[0] > maxFiles) throw new IOException("Folder has more than " + maxFiles + " files. Is this the right folder?");
                        bytes[0] += a.size();
                        if (bytes[0] > maxBytes) throw new IOException("Folder is larger than " + (maxBytes >> 20) + " MB. Is this the right folder?");
                        Path dest = to.resolve(from.relativize(f).toString());
                        Files.copy(f, dest, StandardCopyOption.COPY_ATTRIBUTES);   // keeps the executable bit
                        return FileVisitResult.CONTINUE;
                    }
                });
    }
}