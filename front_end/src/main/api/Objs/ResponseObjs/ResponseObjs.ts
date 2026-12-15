



import { ResponseType } from "./ResponseType.ts";
import { API_GAME_RESULTS } from "../ApiObjs.ts";

import type {
    ApiFen, ApiGameResult, ApiValidMove, ApiEngine, ApiPlayer, ApiSave, ApiOption, ApiPreset
} from "../ApiObjs.ts";

/** Sent after anything changes the board: move, computer move, undo, new game, load, use engine. */
export interface BaseResponse {
    readonly ok: boolean;
    readonly type: ResponseType;
}

export interface SuccessResponse extends BaseResponse {
    readonly ok: true;
}

export interface FailureResponse extends BaseResponse {
    readonly ok: false;
    readonly type: ResponseType.Failure;
    readonly reason: string;
}

export interface UpdateBoardReply extends SuccessResponse {
    readonly type: ResponseType.UpdateBoard;
    fen: ApiFen;
    is_new_game: boolean;
    game_over: ApiGameResult;
}

export const isUpdateBoard = (r: BaseResponse): r is UpdateBoardReply =>
    r.ok && r.type === ResponseType.UpdateBoard;


export const isGameOver = (r: Pick<UpdateBoardReply, 'game_over'>): boolean =>
    r.game_over !== API_GAME_RESULTS.RUNNING;

export interface GetValidMovesReply extends SuccessResponse {
    readonly type: ResponseType.GetValidMoves;
    moves: ApiValidMove[];
}

// ----- engines -----
export interface ListEnginesReply extends SuccessResponse {
    readonly type: ResponseType.ListEngines;
    engines: ApiEngine[];                // the built-in one has builtin: true
}
export interface ListEngineOptionsReply extends SuccessResponse {
    readonly type: ResponseType.ListEngineOptions;
    preset_options: ApiPreset[];
    advanced_options?: ApiOption[];   // only when the request had advanced: true
}
export interface SetEngineOptionReply extends SuccessResponse {
    readonly type: ResponseType.SetEngineOption;
    property: ApiOption;          // the option as the engine now holds it
}
export interface SetEnginePresetReply extends SuccessResponse {
    readonly type: ResponseType.SetEnginePreset;
    preset: ApiPreset;
}

// ----- saves -----
export interface ListSavesReply extends SuccessResponse {
    readonly type: ResponseType.ListSaves;
    saves: ApiSave[];
}

export interface SaveGameReply extends SuccessResponse {
    readonly type: ResponseType.SaveGame;
    save_id: string;
    name: string;
    saved_at: string;
}

export interface ListPlayersReply extends SuccessResponse {
    readonly type: ResponseType.ListPlayers;
    players: ApiPlayer[];
}
export interface SetCurrentPlayerReply extends SuccessResponse {
    readonly type: ResponseType.SetCurrentPlayer;
    player: ApiPlayer;
    image_path?: string;                 // only if the picture exists on disk
}
export interface ListOpponentReply extends SuccessResponse {
    readonly type: ResponseType.ListOpponent;
    opponent: ApiPlayer;
}