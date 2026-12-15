import { isGameOver } from "../api/Objs/ResponseObjs/ResponseObjs.ts";

import type {
    UpdateBoardReply, GetValidMovesReply, ListEnginesReply, ListEngineOptionsReply,
    ListPlayersReply, SetCurrentPlayerReply, ListSavesReply,
    SaveGameReply,
} from "../api/Objs/ResponseObjs/ResponseObjs.ts";
import type {
    ApiColor, ApiSquare, ApiFen, ApiPromotion, ApiEngine, ApiPlayer, ApiSave, ApiOption, ApiPreset, ApiValidMove,
} from "../api/Objs/ApiObjs.ts";
import type {
    RequestMoveRequest, UseEngineRequest, CreatePlayerRequest, SetEngineOptionRequest,
} from "../api/Objs/RequestObjs/RequestObjs.ts";
import { NO_PIECE } from "../common/Objs/ChessObjs/ChessConstants.ts";
import type { Color, Square, Fen, PromotionChoice } from "../common/Objs/ChessObjs/ChessConstants.ts";
import type { InterimMove, ValidMove } from "../common/Objs/ChessObjs/ChessMove.ts";
import type { EngineObj } from "../common/Objs/EngineObjs/Engine.ts";
import type { EngineOptionBase, PresetOption, OptionName, OptionValue } from "../common/Objs/EngineObjs/OptionObjs.ts";
import type { PlayerId } from "../common/Objs/PlayerObjs/PlayerConstants.ts";
import type { PlayerObj, NewPlayer } from "../common/Objs/PlayerObjs/PlayerObj.ts";
import type { SaveId, SaveObj } from "../common/Objs/SaveObjs/SaveObjs.ts";
import type { MoveResult } from "../common/Objs/ChessObjs/ChessConstants.ts";
import type { EngineOptions } from "../common/Objs/EngineObjs/OptionObjs.ts";
import type { ListEngineOptionsRequest } from "../api/Objs/RequestObjs/RequestObjs.ts";
import type { EnginePath } from "../common/Objs/EngineObjs/Engine.ts";
import type { InstallEngineRequest } from "../api/Objs/RequestObjs/RequestObjs.ts";
// Naming rule: toApiX = panel type -> API type (or request params).
//              fromApiX = API type or reply -> panel type (or panel payload).
// If the wire changes, edit the body of one function here.

// ===== primitives =====
export const toApiColor = (c: Color): ApiColor => c;
export const toApiSquare = (s: Square): ApiSquare => s as ApiSquare;
export const fromApiSquare = (s: ApiSquare): Square => s as Square;
export const toApiFen = (f: Fen): ApiFen => f;
export const fromApiFen = (f: ApiFen): Fen => f;

/** The backend only accepts UPPERCASE Q R B N, even for black. */
export const toApiPromotion = (p: PromotionChoice): ApiPromotion =>
    (p === NO_PIECE ? '' : p.toUpperCase()) as ApiPromotion;

// ===== board =====
export const toApiMove = (m: InterimMove): Omit<RequestMoveRequest, 'type'> =>
    ({ from: toApiSquare(m.from), to: toApiSquare(m.to), promotion: toApiPromotion(m.promotion) });

export const fromApiValidMove = (m: ApiValidMove): ValidMove => ({ to: fromApiSquare(m.to) });
export const fromApiValidMoves = (r: GetValidMovesReply) => ({ moves: r.moves.map(fromApiValidMove) });

/** Any reply that changes the board: move, undo, new game, load, use engine. */
export const fromApiBoardUpdate = (r: UpdateBoardReply): MoveResult =>
    ({ fen: fromApiFen(r.fen), isGameOver: isGameOver(r) });

// ===== engines =====
export const toApiEngine = (e: EngineObj): ApiEngine => ({ ...e });          // VERIFY field names
export const fromApiEngine = (e: ApiEngine): EngineObj => ({ ...e } as EngineObj);
export const toApiUseEngine = (e: EngineObj): Omit<UseEngineRequest, 'type'> => ({ engine: toApiEngine(e) });
export const fromApiEngines = (r: ListEnginesReply) => ({ engines: r.engines.map(fromApiEngine) });
export const toApiInstallEngine = (path: EnginePath): Omit<InstallEngineRequest, 'type'> => ({ path });

// Option and preset shapes follow the Java toJson(); adjust if OptionObjs differs.
export const fromApiOption = (o: ApiOption): EngineOptionBase => ({ ...o } as EngineOptionBase);

export const fromApiPreset = (p: ApiPreset): PresetOption =>
    p.supported
        ? { label: p.label, supported: true, properties: p.properties.map(fromApiOption) }
        : { label: p.label, supported: false };

export const fromApiEngineOptions = (r: ListEngineOptionsReply): { engineOptions: EngineOptions } => ({
    engineOptions: {
        presetOptions: r.preset_options.map(fromApiPreset),
        advancedOptions: (r.advanced_options ?? []).map(fromApiOption),
    },
});

export const toApiEngineOptionsQuery = (): Omit<ListEngineOptionsRequest, 'type'> =>
    ({ advanced: true });

/** `value` is undefined for buttons, which drops the key on the wire. */
export const toApiOption = (name: OptionName, value: OptionValue): Omit<SetEngineOptionRequest, 'type'> =>
    ({ property: name, value });

// ===== players =====
export const toApiPlayerId = (id: PlayerId): { player_id: string } => ({ player_id: String(id) });

export const fromApiPlayer = (p: ApiPlayer): PlayerObj =>
    ({ id: p.player_id as PlayerId, name: p.name, elo: p.elo ?? 0, imagePath: p.imageFile ?? null });

export const toApiNewPlayer = (p: NewPlayer): Omit<CreatePlayerRequest, 'type'> => ({
    name: p.name,
    elo: p.elo,
    image_path: p.imagePath ?? undefined,
    password_hash: p.passwordHash,
});

/** The list reply doesn't say who is current, so the caller passes it in. */
export const fromApiPlayerList = (r: ListPlayersReply, currentPlayerId: PlayerId | null) =>
    ({ players: r.players.map(fromApiPlayer), currentPlayerId });

export const fromApiCurrentPlayerId = (r: SetCurrentPlayerReply): PlayerId =>
    fromApiPlayer(r.player).id;

// ===== saves =====
export const toApiSaveId = (id: SaveId): { save_id: string } => ({ save_id: String(id) });
export const toApiSaveName = (name: string): { name: string } => ({ name });
export const fromApiSave = (s: ApiSave): SaveObj => ({ id: s.save_id as SaveId, name: s.name });
export const fromApiSaveList = (r: ListSavesReply) => ({ saves: r.saves.map(fromApiSave) });
export const fromApiSaveGame = (r: SaveGameReply): SaveObj => ({id: r.save_id as SaveId, name: r.name});