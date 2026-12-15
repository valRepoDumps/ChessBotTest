import  type { Square, Color, PromotionTarget } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import  type { PanelView } from "./PanelView.ts";
import { PANEL_NAMES } from "../../dashboard/panels/common/PanelConstants.ts"
import  type { Chessgame } from "../../common/Objs/ChessObjs/Chessgame.ts";

export const SQUARE_MARKS = { SELECTED: 'selected', MOVE: 'move' } as const;
//code to mark valid moves squares. 
export type SquareMark = typeof SQUARE_MARKS[keyof typeof SQUARE_MARKS];

export interface PromotionPrompt {
    from: Square;
    to: Square;
    color: Color;
    choices: readonly PromotionTarget[];   // already limited to this colour
}

export interface BoardPanelView extends PanelView {
    type: typeof PANEL_NAMES.BOARD_PANEL_NAME;
    //panel type
    game: Chessgame;
    //game to display
    selected: Square | null;
    //curent sqaure being selected. 
    marks: Partial<Record<Square, SquareMark>>;
    //square to be highlighted, and the type of highlights. 
    promotion: PromotionPrompt | null;   
    // non-null = show the promotion picker
}