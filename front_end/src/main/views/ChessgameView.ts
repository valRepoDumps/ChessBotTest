import { Chessgame } from "../common/Objs/ChessObjs/Chessgame";
import { Square } from "../common/Objs/ChessObjs/ChessConstants";
import { ENGINE_STATES, EngineState } from "../common/Objs/EngineObjs/Engine";

export const NOT_SELECTED = null;
export const NO_HIGHLIGHTS = [];


export interface ChessgameView{
    chessgame: Chessgame;
    highlights: Square[];
    selected: Square | typeof NOT_SELECTED;
}