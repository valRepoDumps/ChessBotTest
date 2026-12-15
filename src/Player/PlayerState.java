package Player;

import com.google.gson.JsonObject;
import org.jetbrains.annotations.NotNull;

import java.nio.file.Path;
import java.util.UUID;

public class PlayerState {
    public static final String KEY = "player_id";
    public static final String NAME = "name";
    public static final String ELO = "elo";
    public static final PlayerState DEFAULT_PLAYER =
            new PlayerState("Anonymous", 1000, null);

    private final String id;        // stable, survives renames
    private String name;
    private int elo;
    private String imageFile;       // file name inside a ProfilePicStore folder, null = no picture

    public PlayerState(String name, int elo) {
        this(UUID.randomUUID().toString(), name, elo, null);
    }

    /** Only the file name of imagePath is kept, so profiles survive moving the folder. */
    public PlayerState(String name, int elo, Path imagePath) {
        this(UUID.randomUUID().toString(), name, elo, fileNameOf(imagePath));
    }

    /** Used when loading a saved player: keeps the saved id instead of generating a new one. */
    private PlayerState(String id, String name, int elo, String imageFile) {
        this.id = id;
        this.name = name;
        this.elo = elo;
        this.imageFile = imageFile;
    }

    public String getId() { return id; }
    public String getName() { return name; }
    public int getElo() { return elo; }
    public String getImageFile() { return imageFile; }

    public void updatePlayerName(String newName) { this.name = newName; }

    public void updatePlayerElo(int newElo) { this.elo = newElo; }

    public void updatePlayerImage(Path newImagePath) {
        this.imageFile = fileNameOf(newImagePath);
    }

    void setImageFile(String fileName) { this.imageFile = fileName; }

    // ------------------------------------------------------------------ saving / loading

    public JsonObject toJson() {
        JsonObject s = new JsonObject();
        s.addProperty(KEY, id);
        s.addProperty(NAME, name);
        s.addProperty(ELO, elo);
        if (imageFile != null) s.addProperty("imageFile", imageFile);
        return s;
    }

    /**
     * Rebuilds a player from {@link #toJson()} output.
     *
     * @throws IllegalArgumentException if a required field is missing or the id is not a UUID
     *                                  (ids become file names, so anything else is rejected).
     */
    @NotNull
    public static PlayerState fromJson(@NotNull JsonObject json) {
        try {
            String id = UUID.fromString(json.get(KEY).getAsString()).toString();
            String name = json.get(NAME).getAsString();
            int elo = json.get(ELO).getAsInt();

            String imageFile = null;
            if (json.has("imageFile") && !json.get("imageFile").isJsonNull()) {
                // keep only the last path segment so a hand-edited file can't point outside the store
                imageFile = fileNameOf(Path.of(json.get("imageFile").getAsString()));
            }
            return new PlayerState(id, name, elo, imageFile);
        } catch (RuntimeException e) {   // missing field, wrong type, bad UUID, bad path
            throw new IllegalArgumentException("Invalid player data: " + e.getMessage(), e);
        }
    }

    private static String fileNameOf(Path path) {
        if (path == null) return null;
        Path name = path.getFileName();
        return name == null ? null : name.toString();
    }

    @NotNull
    @Override
    public String toString() {
        return name + " (" + elo + ")";
    }

    @Override
    public boolean equals(Object obj){
        return (obj instanceof PlayerState) &&
                ((PlayerState) obj).getId().equals(this.getId());
    }
}