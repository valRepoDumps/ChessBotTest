import type { FailureResponse, BaseResponse } from "../Objs/ResponseObjs/ResponseObjs.ts";
import type { BaseRequest } from "../Objs/RequestObjs/RequestObjs.ts";
import { RequestType } from "../Objs/RequestObjs/RequestType.ts";
import { ResponseType } from "../Objs/ResponseObjs/ResponseType.ts";

import type * as Req from "../Objs/RequestObjs/RequestObjs.ts";
import type * as Res from "../Objs/ResponseObjs/ResponseObjs.ts";

// ===== Type level: each request type -> its request and its reply =====
interface RegistryEntry<K extends RequestType> {
    request: BaseRequest & { readonly type: K };      // the request's `type` must equal its key
    response: BaseResponse;
}
type RegistryShape = { [K in RequestType]: RegistryEntry<K> };

/*
*List the request and response for a request type. 
*/
export interface RequestRegistry extends RegistryShape {
    [RequestType.ListEngines]:         { request: Req.ListEnginesRequest;         response: Res.ListEnginesReply };
    [RequestType.InstallEngine]:       { request: Req.InstallEngineRequest;       response: Res.ListEnginesReply };
    [RequestType.UseEngine]:           { request: Req.UseEngineRequest;           response: Res.UpdateBoardReply };
    [RequestType.ListEngineOptions]:   { request: Req.ListEngineOptionsRequest;   response: Res.ListEngineOptionsReply };
    [RequestType.SetEngineOption]:     { request: Req.SetEngineOptionRequest;     response: Res.SetEngineOptionReply };
    [RequestType.SetEnginePreset]:     { request: Req.SetEnginePresetRequest;     response: Res.SetEnginePresetReply };

    [RequestType.GetValidMoves]:       { request: Req.GetValidMovesRequest;       response: Res.GetValidMovesReply };
    [RequestType.RequestMove]:         { request: Req.RequestMoveRequest;         response: Res.UpdateBoardReply };
    [RequestType.RequestComputerMove]: { request: Req.RequestComputerMoveRequest; response: Res.UpdateBoardReply };
    [RequestType.UndoTurn]:            { request: Req.UndoTurnRequest;            response: Res.UpdateBoardReply };
    [RequestType.NewGame]:             { request: Req.NewGameRequest;             response: Res.UpdateBoardReply };

    [RequestType.ListSaves]:           { request: Req.ListSavesRequest;           response: Res.ListSavesReply };
    [RequestType.SaveGame]:            { request: Req.SaveGameRequest;            response: Res.ListSavesReply };
    [RequestType.DeleteSave]:          { request: Req.DeleteSaveRequest;          response: Res.ListSavesReply };
    [RequestType.LoadGame]:            { request: Req.LoadGameRequest;            response: Res.UpdateBoardReply };

    [RequestType.ListPlayers]:         { request: Req.ListPlayersRequest;         response: Res.ListPlayersReply };
    [RequestType.CreatePlayer]:        { request: Req.CreatePlayerRequest;        response: Res.ListPlayersReply };
    [RequestType.DeletePlayer]:        { request: Req.DeletePlayerRequest;        response: Res.ListPlayersReply };
    [RequestType.SetCurrentPlayer]:    { request: Req.SetCurrentPlayerRequest;    response: Res.SetCurrentPlayerReply };
    [RequestType.GetOpponent]:         { request: Req.GetOpponentRequest;         response: Res.ListOpponentReply };
}

/*
*The parameters for any given RequestType. 
*/
export type RequestParams<K extends RequestType> = Omit<RegistryEntry<K>['request'] & RequestRegistry[K]['request'], 'type'>;

export type Reply<K extends RequestType> = RequestRegistry[K]['response'] | FailureResponse;
//either successful reply, or receive failure response.
// ===== Run time: what to expect back, what must be in it, how long to wait =====
interface RuntimeEntry<K extends RequestType> {
    response: RequestRegistry[K]['response']['type'];                 // the reply's `type` must match
    //get the type of response. 
    required: readonly (keyof RequestRegistry[K]['response'])[];      // fields a success must contain
    timeoutMs?: number;
}
export const REGISTRY: { [K in RequestType]: RuntimeEntry<K> } = {
    [RequestType.ListEngines]:         { response: ResponseType.ListEngines,       required: ['engines'], timeoutMs: 30_000 },  // starts each candidate engine
    [RequestType.InstallEngine]:       { response: ResponseType.ListEngines,       required: ['engines'], timeoutMs: 30_000 },
    [RequestType.UseEngine]:           { response: ResponseType.UpdateBoard,       required: ['fen', 'game_over'] },
    [RequestType.ListEngineOptions]:   { response: ResponseType.ListEngineOptions, required: ['preset_options'] },
    [RequestType.SetEngineOption]:     { response: ResponseType.SetEngineOption,   required: ['property'] },
    [RequestType.SetEnginePreset]:     { response: ResponseType.SetEnginePreset,   required: ['preset'] },

    [RequestType.GetValidMoves]:       { response: ResponseType.GetValidMoves,     required: ['moves'], timeoutMs: 5_000 },
    [RequestType.RequestMove]:         { response: ResponseType.UpdateBoard,       required: ['fen', 'game_over'] },
    [RequestType.RequestComputerMove]: { response: ResponseType.UpdateBoard,       required: ['fen', 'game_over'], timeoutMs: 60_000 },
    [RequestType.UndoTurn]:            { response: ResponseType.UpdateBoard,       required: ['fen', 'game_over'] },
    [RequestType.NewGame]:             { response: ResponseType.UpdateBoard,       required: ['fen', 'game_over'] },

    [RequestType.ListSaves]:           { response: ResponseType.ListSaves,         required: ['saves'] },
    [RequestType.SaveGame]:            { response: ResponseType.ListSaves,         required: ['saves'] },
    [RequestType.DeleteSave]:          { response: ResponseType.ListSaves,         required: ['saves'] },
    [RequestType.LoadGame]:            { response: ResponseType.UpdateBoard,       required: ['fen', 'game_over'] },

    [RequestType.ListPlayers]:         { response: ResponseType.ListPlayers,       required: ['players'] },
    [RequestType.CreatePlayer]:        { response: ResponseType.ListPlayers,       required: ['players'] },
    [RequestType.DeletePlayer]:        { response: ResponseType.ListPlayers,       required: ['players'] },
    [RequestType.SetCurrentPlayer]:    { response: ResponseType.SetCurrentPlayer,  required: ['player'] },
    [RequestType.GetOpponent]:         { response: ResponseType.ListOpponent,      required: ['opponent'] },
};