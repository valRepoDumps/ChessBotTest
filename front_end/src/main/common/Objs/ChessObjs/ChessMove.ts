import type  { Square } from "./ChessConstants.ts";
import  type { PromotionChoice } from "./ChessConstants.ts";

export interface ValidMove { to: Square }
//backend only return to, when being given from. 

export interface InterimMove {
    from: Square;
    to: Square;
    promotion: PromotionChoice;   // NO_PIECE = not a promotion
}

