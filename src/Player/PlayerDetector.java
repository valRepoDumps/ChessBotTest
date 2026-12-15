package Player;

import Common.FilesManagementUtils;
import org.jetbrains.annotations.NotNull;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Finds saved players. Every player lives in its own folder named after the player:
 *
 *   resources/Players/Alice/player.json
 *   resources/Players/Alice/profile.png
 *
 * Same idea as EngineDetector: point it at a folder you know and it looks within maxDepth levels,
 * shallowest first. A "player.json" counts only if it parses into a valid {@link PlayerState};
 * anything else is skipped. Nothing is launched.
 *
 * Usage:
 *   List<PlayerState> all = PlayerDetector.detect();                       // default folder
 *   List<PlayerState> more = PlayerDetector.detect(Path.of("C:/chess"));   // any folder
 *   Optional<PlayerState> p = PlayerDetector.findById(id);
 */
public final class PlayerDetector {
    public static final Path PLAYERS_FOLDER = Path.of("resources", "Players");

    /** The file inside each player folder that holds the player data. */
    public static final String PLAYER_FILE_NAME = "player.json";

    /** known/<player folder>/player.json is 2 levels. */
    private static final int DEFAULT_DEPTH = 2;

    private PlayerDetector() {}

    /** All players saved in the default players folder. */
    public static List<PlayerState> detect() {
        return detect(PLAYERS_FOLDER, DEFAULT_DEPTH, Integer.MAX_VALUE);
    }

    /** All players within 2 levels of the known folder. */
    public static List<PlayerState> detect(Path known) {
        return detect(known, DEFAULT_DEPTH, Integer.MAX_VALUE);
    }

    /** All players within maxDepth levels of the known folder. */
    public static List<PlayerState> detect(Path known, int maxDepth) {
        return detect(known, maxDepth, Integer.MAX_VALUE);
    }

    /** The first player found. */
    public static Optional<PlayerState> detectFirst(Path known) {
        return detect(known, DEFAULT_DEPTH, 1).stream().findFirst();
    }

    /** Looks a player up by id in the default players folder. */
    public static Optional<PlayerState> findById(@NotNull String id) {
        return detect().stream().filter(p -> p.getId().equals(id)).findFirst();
    }

    /**
     * The folder (a direct child of {@link #PLAYERS_FOLDER}) that holds this player id.
     * Searching by id, not by name, is what lets a renamed player be found and moved.
     */
    @NotNull
    public static Optional<Path> findFolder(@NotNull String id) {
        Path root = PLAYERS_FOLDER.toAbsolutePath().normalize();

        for (Path file : FilesManagementUtils.findFiles(root, DEFAULT_DEPTH, PlayerDetector::isPlayerFile)) {
            Path folder = file.getParent();
            // only real player folders: a stray player.json directly in the root must never be treated as one
            if (folder == null || !root.equals(folder.getParent())) continue;

            if (probe(file).map(p -> p.getId().equals(id)).orElse(false)) return Optional.of(folder);
        }
        return Optional.empty();
    }

    /** The picture file of a player, if it has one and it exists. */
    public static Optional<Path> profilePicture(@NotNull PlayerState player) {
        String file = player.getImageFile();
        if (file == null) return Optional.empty();

        return findFolder(player.getId())
                .map(folder -> folder.resolve(file))
                .filter(Files::isRegularFile);
    }

    private static List<PlayerState> detect(Path known, int maxDepth, int limit) {
        // LinkedHashMap: the same id found twice (e.g. a backup copy in a subfolder) keeps the shallowest one
        Map<String, PlayerState> found = new LinkedHashMap<>();

        for (Path candidate : FilesManagementUtils.findFiles(known, maxDepth, PlayerDetector::isPlayerFile)) {
            probe(candidate).ifPresent(p -> found.putIfAbsent(p.getId(), p));
            if (found.size() >= limit) break;
        }
        return new ArrayList<>(found.values());
    }

    private static boolean isPlayerFile(Path file) {
        Path fileName = file.getFileName();
        return fileName != null && fileName.toString().toLowerCase(Locale.ROOT).equals(PLAYER_FILE_NAME);
    }

    /** Reads the file and checks it really is a player. */
    private static Optional<PlayerState> probe(Path file) {
        try {
            return Optional.of(PlayerState.fromJson(FilesManagementUtils.readJson(file)));
        } catch (IOException | IllegalArgumentException e) {
            return Optional.empty();   // unreadable, not json, or not a player
        }
    }
}