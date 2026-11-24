package FrontEndConnection.ApiRequests.PlayerRequests;

import FrontEndConnection.ApiRequests.ApiRequest;
import FrontEndConnection.FrontEndState;
import Player.PlayerDetector;
import Player.PlayerState;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import static FrontEndConnection.ApiRequests.ApiRequest.base;

/** Lists every saved player, sending only id and name. Use {@link GetPlayerRequest} for the rest. */
public final class ListPlayersRequest implements ApiRequest {
    @Override
    public JsonObject request(FrontEndState state, JsonObject req, String id) {
        JsonArray arr = new JsonArray();
        for (PlayerState p : PlayerDetector.detect()) {
            JsonObject entry = new JsonObject();
            entry.addProperty("player_id", p.getId());
            entry.addProperty("name", p.getName());
            arr.add(entry);
        }

        JsonObject o = base("list_players_response", id);
        o.addProperty("ok", true);
        o.add("players", arr);
        return o;
    }
}