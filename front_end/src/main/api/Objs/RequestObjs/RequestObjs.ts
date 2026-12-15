
import type { ApiColor, ApiSquare, ApiFen, ApiPromotion, ApiEngine } from "../ApiObjs.ts";
import type { SaveId } from "../../../common/Objs/SaveObjs/SaveObjs.ts";
import type { PlayerId } from "../../../common/Objs/PlayerObjs/PlayerConstants.ts";
import type { ApiEnginePath } from "../ApiObjs.ts";
import { RequestType } from "./RequestType.ts";
/** Promotion letter. The backend only accepts UPPERCASE Q R B N; '' means no promotion. */
export interface BaseRequest {
    readonly type: RequestType;
}

// ----- engines -----
export interface ListEnginesRequest extends BaseRequest { readonly type: RequestType.ListEngines; }
export interface InstallEngineRequest extends BaseRequest { readonly type: RequestType.InstallEngine; path: ApiEnginePath; }
export interface UseEngineRequest extends BaseRequest { readonly type: RequestType.UseEngine; engine: ApiEngine; }
export interface ListEngineOptionsRequest extends BaseRequest {
    readonly type: RequestType.ListEngineOptions;
    advanced?: boolean;                  // true = also send the raw option list
}
export interface SetEngineOptionRequest extends BaseRequest {
    readonly type: RequestType.SetEngineOption;
    property: string;
    value?: string;                      // omitted for buttons
}
export interface SetEnginePresetRequest extends BaseRequest {
    readonly type: RequestType.SetEnginePreset;
    preset: string;
    values: string[];                    // one per option, in the preset's order
}

// ----- board -----
export interface GetValidMovesRequest extends BaseRequest { readonly type: RequestType.GetValidMoves; square: ApiSquare; }
export interface RequestMoveRequest extends BaseRequest {
    readonly type: RequestType.RequestMove;
    from: ApiSquare;
    to: ApiSquare;
    promotion: ApiPromotion;
}
export interface RequestComputerMoveRequest extends BaseRequest {
    readonly type: RequestType.RequestComputerMove;
    computer_side: ApiColor;                // required: the backend does not remember it
}
export interface UndoTurnRequest extends BaseRequest { readonly type: RequestType.UndoTurn; turns: string; }
export interface NewGameRequest extends BaseRequest { readonly type: RequestType.NewGame; fen: ApiFen; }

// ----- saves -----
export interface ListSavesRequest extends BaseRequest { readonly type: RequestType.ListSaves; }
export interface SaveGameRequest extends BaseRequest { readonly type: RequestType.SaveGame; name: string; }
export interface DeleteSaveRequest extends BaseRequest { readonly type: RequestType.DeleteSave; save_id: SaveId; }
export interface LoadGameRequest extends BaseRequest { readonly type: RequestType.LoadGame; save_id: SaveId; }

// ----- players -----
export interface ListPlayersRequest extends BaseRequest { readonly type: RequestType.ListPlayers; }
export interface CreatePlayerRequest extends BaseRequest {
    readonly type: RequestType.CreatePlayer;
    name: string;
    elo: number;
    image_path?: string;                 // the Java throws if this is missing (see the fixes list)
    password_hash?: string;              // placeholder, not used yet
}
export interface DeletePlayerRequest extends BaseRequest {
    readonly type: RequestType.DeletePlayer;
    player_id: PlayerId;
    password_hash?: string;
}
export interface SetCurrentPlayerRequest extends BaseRequest {
    readonly type: RequestType.SetCurrentPlayer;
    player_id: PlayerId;
    password_hash?: string;
}
export interface GetOpponentRequest extends BaseRequest { readonly type: RequestType.GetOpponent; }