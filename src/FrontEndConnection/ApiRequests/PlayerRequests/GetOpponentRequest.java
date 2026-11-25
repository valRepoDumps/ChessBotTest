package FrontEndConnection.ApiRequests.PlayerRequests;

import FrontEndConnection.ApiRequests.ApiRequest;
import FrontEndConnection.FrontEndState;
import Player.PlayerDetector;
import Player.PlayerState;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import static FrontEndConnection.ApiRequests.ApiRequest.base;

public class GetOpponentRequest implements ApiRequest {
    @Override
    public JsonObject request(FrontEndState state, JsonObject req, String id) {

        JsonObject o = base("list_opponent_response", id);
        o.addProperty("ok", true);
        o.add("opponent", state.getCurrentOpponent().toJson());
        return o;
    }
}
