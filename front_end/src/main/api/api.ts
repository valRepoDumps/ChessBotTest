import { sendRequest } from "./common/RequestUtils.ts";
import { RequestType } from "./Objs/RequestObjs/RequestType.ts";
import type { RequestParams, Reply } from "./common/RequestRegistry.ts";

/**
 * Builds the function for one request type: params in, typed reply out.
 * Params are optional only for requests that take none.
 */
const endpoint = <K extends RequestType>(type: K) =>
    (params: RequestParams<K> = {} as RequestParams<K>): Promise<Reply<K>> =>
        sendRequest(type, params);

export const api = {
    // ----- engines -----
    listEngines:       endpoint(RequestType.ListEngines),         // -> ListEnginesReply
    installEngine:     endpoint(RequestType.InstallEngine),       // -> ListEnginesReply
    useEngine:         endpoint(RequestType.UseEngine),           // -> UpdateBoardReply
    listEngineOptions: endpoint(RequestType.ListEngineOptions),   // -> ListEngineOptionsReply
    setEngineOption:   endpoint(RequestType.SetEngineOption),     // -> SetEngineOptionReply
    setEnginePreset:   endpoint(RequestType.SetEnginePreset),     // -> SetEnginePresetReply

    // ----- board -----
    getValidMoves:       endpoint(RequestType.GetValidMoves),       // -> GetValidMovesReply
    requestMove:         endpoint(RequestType.RequestMove),         // -> UpdateBoardReply
    requestComputerMove: endpoint(RequestType.RequestComputerMove), // -> UpdateBoardReply
    undoTurn:            endpoint(RequestType.UndoTurn),            // -> UpdateBoardReply
    newGame:             endpoint(RequestType.NewGame),             // -> UpdateBoardReply

    // ----- saves -----
    listSaves:  endpoint(RequestType.ListSaves),    // -> ListSavesReply
    saveGame:   endpoint(RequestType.SaveGame),     // -> ListSavesReply
    deleteSave: endpoint(RequestType.DeleteSave),   // -> ListSavesReply
    loadGame:   endpoint(RequestType.LoadGame),     // -> UpdateBoardReply

    // ----- players -----
    listPlayers:      endpoint(RequestType.ListPlayers),       // -> ListPlayersReply
    createPlayer:     endpoint(RequestType.CreatePlayer),      // -> ListPlayersReply
    deletePlayer:     endpoint(RequestType.DeletePlayer),      // -> ListPlayersReply
    setCurrentPlayer: endpoint(RequestType.SetCurrentPlayer),  // -> SetCurrentPlayerReply
    getOpponent:      endpoint(RequestType.GetOpponent),       // -> ListOpponentReply
} as const;

/*Usage
const r = await api.requestMove({ from: 'e2', to: 'e4', promotion: '' });
if (r.ok) r.fen; else r.reason;
*/