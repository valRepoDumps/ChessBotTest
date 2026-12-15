// Wire-level shapes, exactly as the Java sends and expects them.
// Imports nothing from common/, so the API package stands alone.

import type { GameResult } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import { GAME_RESULTS } from "../../common/Objs/ChessObjs/ChessConstants.ts";
export const API_GAME_RESULTS = GAME_RESULTS;

export type ApiColor = 'w' | 'b';
export type ApiFile = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';
export type ApiRank = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
export type ApiSquare = `${ApiFile}${ApiRank}`;
export type ApiFen = string;
export type ApiEnginePath = string;

/** Uppercase Q R B N for BOTH colours; '' = not a promotion. */
export type ApiPromotion = 'Q' | 'R' | 'B' | 'N' | '';

/** 'w' / 'b' = that side won, 'draw', or 'indeterminate' while the game runs. */
export type ApiGameResult = GameResult;

export interface ApiValidMove { from: ApiSquare; to: ApiSquare; captured: ApiSquare}          // VERIFY vs JsonUtils.movesToJsonArray

export interface ApiEngine {                               // VERIFY vs EngineInfo.toJson()
    name: string;
    author?: string;
    path?: string;
    builtin?: boolean;
}

export interface ApiPlayer {                              
    player_id: string;
    name: string;
    elo?: number;
    imageFile?: string;
}

export interface ApiSave {                                 
    save_id: string;
    name: string;
}

// ----- engine options: EngineProperty.toJson(). Every value is TEXT, even for checks and spins. -----
export interface ApiOptionBase {
    name: string;
    type: 'check' | 'spin' | 'combo' | 'button' | 'string';
    default_value: string | null;
    value: string | null;
    current_value: string | null;
}
export interface ApiSpinOption extends ApiOptionBase { type: 'spin'; min: number; max: number; }   // min/max assumed
export interface ApiComboOption extends ApiOptionBase { type: 'combo'; vars: string[]; }           // vars assumed
export type ApiOption = ApiOptionBase | ApiSpinOption | ApiComboOption;

/** CompositeEngineProperty.toJson(): `properties` only exists when supported. */
export type ApiPreset =
    | { label: string; supported: true; properties: ApiOption[] }
    | { label: string; supported: false };