import { PanelDisplayMessage } from "../../dashboard/panels/Panel.ts";
import { Chessgame } from "../../common/Objs/ChessObjs/Chessgame.ts";
import { Square } from "../../common/Objs/ChessObjs/ChessConstants.ts";

export const SQUARE_MARKS = { SELECTED: 'selected', MOVE: 'move' } as const;   // no CAPTURE: the backend doesn't say
export type SquareMark = typeof SQUARE_MARKS[keyof typeof SQUARE_MARKS];

export interface BoardDisplayView {
    message: PanelDisplayMessage;
    game: Chessgame;
    selected: Square | null;
    marks: Partial<Record<Square, SquareMark>>;
    // no `promotion`: the picker is now the program's job (see the hook)
}