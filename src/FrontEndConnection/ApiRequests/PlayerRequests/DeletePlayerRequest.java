package FrontEndConnection.ApiRequests.PlayerRequests;

import FrontEndConnection.ApiRequests.ApiRequest;
import FrontEndConnection.FrontEndState;
import Player.PlayerDetector;
import Player.PlayerInstaller;
import Player.PlayerState;
import com.google.gson.JsonObject;

import java.io.IOException;
import java.util.Optional;

import static Common.JsonUtils.str;
import static FrontEndConnection.ApiRequests.ApiRequest.base;
import static FrontEndConnection.ApiRequests.ApiRequest.describe;
import static FrontEndConnection.ApiRequests.ApiRequest.failure;

/**
 * Deletes a player (its whole folder: data and picture).
 *
 * <p>Request fields: "player_id", "password_hash" (placeholder, read but not used yet).
 * Refuses to delete the player that is currently the current player or the current opponent
 * in the {@link FrontEndState}.
 */
public final class DeletePlayerRequest implements ApiRequest {
    @Override
    public JsonObject request(FrontEndState state, JsonObject req, String id) {
        String playerId = str(req, "player_id");
        if (playerId == null || playerId.isBlank()) return failure(id, "player_id is required");

        // TODO: placeholder, check it against the player's password once passwords exist
        String passwordHash = str(req, "password_hash");

        Optional<PlayerState> found = PlayerDetector.findById(playerId.trim());
        if (found.isEmpty()) return failure(id, "Player not found: " + playerId);

        // never delete a player that is in use right now
        if (found.get().equals(state.getCurrentPlayer())) {
            return failure(id, "Cannot delete the current player. Switch to another player first.");
        }
        if (found.get().equals(state.getCurrentOpponent())) {
            return failure(id, "Cannot delete the current opponent. Switch to another opponent first.");
        }

        try {
            PlayerInstaller.delete(found.get());
        } catch (IOException e) {
            return failure(id, describe(e));
        }

        return new ListPlayersRequest().request(state, req, id);
    }
}