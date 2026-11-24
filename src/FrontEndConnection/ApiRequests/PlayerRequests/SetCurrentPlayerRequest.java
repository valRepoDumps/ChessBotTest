package FrontEndConnection.ApiRequests.PlayerRequests;

import FrontEndConnection.ApiRequests.ApiRequest;
import FrontEndConnection.FrontEndState;
import Player.PlayerDetector;
import Player.PlayerState;
import com.google.gson.JsonObject;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Optional;

import static Common.JsonUtils.str;
import static FrontEndConnection.ApiRequests.ApiRequest.base;
import static FrontEndConnection.ApiRequests.ApiRequest.describe;
import static FrontEndConnection.ApiRequests.ApiRequest.failure;

/**
 * Makes a saved player the current player of the {@link FrontEndState}.
 *
 * <p>Request fields: "player_id", "password_hash" (placeholder, read but not used yet).
 * The response holds "player" (id, name, elo, imageFile) so the front end can show it, and,
 * when the player has a picture that exists on disk, "image_path" with its full path.
 */
public final class SetCurrentPlayerRequest implements ApiRequest {
    @Override
    public JsonObject request(FrontEndState state, JsonObject req, String id) {
        String playerId = str(req, "player_id");
        if (playerId == null || playerId.isBlank()) return failure(id, "player_id is required");

        // TODO: placeholder, check it against the player's password once passwords exist
        String passwordHash = str(req, "password_hash");

        try {
            state.changeCurrentPlayer(playerId.trim());   // throws if no such player is saved
        } catch (IOException e) {
            return failure(id, describe(e));
        }

        PlayerState player = state.getCurrentPlayer();

        JsonObject o = base("set_current_player_response", id);
        o.addProperty("ok", true);
        o.add("player", player.toJson());

        Optional<Path> picture = PlayerDetector.profilePicture(player);
        picture.ifPresent(p -> o.addProperty("image_path", p.toAbsolutePath().toString()));
        return o;
    }
}