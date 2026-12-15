package Player;

import Common.FilesManagementUtils;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import java.util.Set;

/**
 * Safely saves players and installs their profile pictures.
 *
 * Each player gets one folder named after the player, holding the data and the picture together:
 *
 *   resources/Players/Alice/player.json
 *   resources/Players/Alice/profile.png
 *
 * Everything is written through FilesManagementUtils (temp file first, renamed once complete).
 * If two players share a name the second folder becomes "Alice (2)". If a player is renamed,
 * the next {@link #save} renames the folder too, picture included.
 *
 * Which method to use:
 *   install(player, image)  - create a new player together with its picture, all or nothing
 *   update(player, ...)     - change some parts of a player; null means "leave as it is"
 *   save(player)            - just write the player's data (no picture handling)
 */
public final class PlayerInstaller {

    private static final Set<String> IMAGE_EXTENSIONS = Set.of(".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp");

    /** The picture is always called profile.&lt;ext&gt; inside the player's own folder. */
    private static final String PICTURE_BASE_NAME = "profile";

    private PlayerInstaller() {}

    // ------------------------------------------------------------------ install / update

    /**
     * Installs a new player: its folder, its data and (if given) its picture.
     *
     * <p>The picture is checked before anything is written. If installing it still fails, the
     * half-created player folder is removed again, so you never get a player without the picture
     * you asked for. A null sourceImage simply installs the player without a picture.
     *
     * @return The player's folder.
     * @throws IllegalArgumentException if the image is missing or not a supported image type.
     */
    @NotNull
    public static Path install(@NotNull PlayerState player, @Nullable Path sourceImage) throws IOException {
        validateImage(sourceImage);

        boolean isNew = PlayerDetector.findFolder(player.getId()).isEmpty();
        Path folder = save(player);
        if (sourceImage == null) return folder;

        try {
            attachPicture(player, folder, sourceImage);
        } catch (IOException | RuntimeException e) {
            if (isNew) deleteFolderQuietly(folder);   // don't leave a half-installed player behind
            throw e;
        }
        return folder;
    }

    /**
     * Changes the given parts of a player and saves it. A null argument means "leave that part
     * unchanged", so a null picture never touches the existing picture (use
     * {@link #removeProfilePicture} to remove one). A new name renames the folder.
     *
     * <p>If saving fails, the player object is put back the way it was.
     *
     * @return The player's folder.
     * @throws IllegalArgumentException if the name is blank, the elo negative, or the image invalid.
     */
    @NotNull
    public static Path update(@NotNull PlayerState player,
                              @Nullable String newName,
                              @Nullable Integer newElo,
                              @Nullable Path newImage) throws IOException {
        if (newName != null && newName.isBlank())
            throw new IllegalArgumentException("Player name cannot be blank");
        if (newElo != null && newElo < 0)
            throw new IllegalArgumentException("elo cannot be negative");
        validateImage(newImage);

        String oldName = player.getName();
        int oldElo = player.getElo();
        String oldImage = player.getImageFile();

        try {
            if (newName != null) player.updatePlayerName(newName.trim());
            if (newElo != null) player.updatePlayerElo(newElo);

            Path folder = save(player);
            if (newImage != null) attachPicture(player, folder, newImage);
            return folder;
        } catch (IOException | RuntimeException e) {
            player.updatePlayerName(oldName);
            player.updatePlayerElo(oldElo);
            player.setImageFile(oldImage);
            throw e;
        }
    }

    // ------------------------------------------------------------------ lower level

    /**
     * Writes the player's data (creates or updates its folder and player.json). Does not touch
     * the picture. A changed name renames the folder.
     *
     * @return The player's folder.
     */
    @NotNull
    public static Path save(@NotNull PlayerState player) throws IOException {
        Path existing = PlayerDetector.findFolder(player.getId()).orElse(null);
        Path folder = chooseFolder(player, existing);

        if (existing != null && !existing.equals(folder)) {
            FilesManagementUtils.moveDirectory(existing, folder);
        }

        FilesManagementUtils.writeJson(folder.resolve(PlayerDetector.PLAYER_FILE_NAME), player.toJson());
        return folder;
    }

    /**
     * Copies an image into the player's folder as profile.&lt;ext&gt;, points the player at it,
     * replaces the previous picture, and saves the player.
     *
     * @throws IllegalArgumentException if the source is missing or not a supported image type.
     */
    public static void installProfilePicture(@NotNull PlayerState player, @NotNull Path sourceImage)
            throws IOException {
        validateImage(sourceImage);
        Path folder = save(player);   // makes sure the player folder exists (and has the right name)
        attachPicture(player, folder, sourceImage);
    }

    /** Removes the player's picture file and saves the player without one. */
    public static void removeProfilePicture(@NotNull PlayerState player) throws IOException {
        String file = player.getImageFile();
        if (file == null) return;

        player.setImageFile(null);
        Path folder = save(player);
        deletePicture(folder, file);
    }

    /**
     * Deletes the player's whole folder (data and picture).
     *
     * @return true if a saved player existed and was deleted.
     */
    public static boolean delete(@NotNull PlayerState player) throws IOException {
        Optional<Path> folder = PlayerDetector.findFolder(player.getId());
        if (folder.isEmpty()) return false;

        FilesManagementUtils.deleteRecursively(folder.get());
        return true;
    }

    // ------------------------------------------------------------------ helpers

    /** Copies the image in, points the player at it and writes player.json. Folder must exist. */
    private static void attachPicture(PlayerState player, Path folder, Path sourceImage) throws IOException {
        String previous = player.getImageFile();

        Path installed = FilesManagementUtils.install(
                sourceImage, folder, PICTURE_BASE_NAME + FilesManagementUtils.extensionOf(sourceImage));

        String newName = installed.getFileName().toString();
        player.setImageFile(newName);
        try {
            FilesManagementUtils.writeJson(folder.resolve(PlayerDetector.PLAYER_FILE_NAME), player.toJson());
        } catch (IOException | RuntimeException e) {
            player.setImageFile(previous);
            throw e;
        }

        if (previous != null && !previous.equals(newName)) {
            deletePicture(folder, previous);   // e.g. the old profile.jpg after a new profile.png
        }
    }

    /** Checks an image before anything is written. A null image is fine (nothing to install). */
    private static void validateImage(@Nullable Path image) {
        if (image == null) return;
        if (!Files.isRegularFile(image)) {
            throw new IllegalArgumentException("Image file not found: " + image);
        }
        if (!IMAGE_EXTENSIONS.contains(FilesManagementUtils.extensionOf(image))) {
            throw new IllegalArgumentException("Unsupported image type: " + image);
        }
    }

    /**
     * Folder named after the player. If another player already uses that name, " (2)", " (3)", ...
     * is appended. The player's own current folder always counts as free, so saving twice
     * never renames anything.
     */
    private static Path chooseFolder(PlayerState player, @Nullable Path own) {
        Path root = PlayerDetector.PLAYERS_FOLDER.toAbsolutePath().normalize();
        String base = FilesManagementUtils.toSafeFileName(player.getName(), "player");

        for (int n = 1; ; n++) {
            Path candidate = root.resolve(n == 1 ? base : base + " (" + n + ")");
            if (!Files.exists(candidate) || isSame(candidate, own)) return candidate;
        }
    }

    private static boolean isSame(Path a, @Nullable Path b) {
        if (b == null) return false;
        try {
            return Files.isSameFile(a, b);   // also true for a case-only rename on case-insensitive filesystems
        } catch (IOException e) {
            return false;
        }
    }

    private static void deletePicture(Path folder, String fileName) {
        // a hand-edited player.json must never be able to make us delete the profile itself
        if (fileName.equalsIgnoreCase(PlayerDetector.PLAYER_FILE_NAME)) return;
        try {
            Files.deleteIfExists(folder.resolve(fileName));
        } catch (IOException ignored) {}
    }

    private static void deleteFolderQuietly(Path folder) {
        try {
            FilesManagementUtils.deleteRecursively(folder);
        } catch (IOException ignored) {}
    }
}