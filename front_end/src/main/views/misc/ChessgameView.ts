import { Chessgame } from "../../common/Objs/ChessObjs/Chessgame.ts";
import { Square } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import { ENGINE_STATES, EngineState } from "../../common/Objs/EngineObjs/Engine.ts";

export const NOT_SELECTED = null;
export const NO_HIGHLIGHTS = [];


export interface ChessgameView{
    chessgame: Chessgame;
    highlights: Square[];
    selected: Square | typeof NOT_SELECTED;
}