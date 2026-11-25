import { Board, Flags } from "./ChessConstants";
export interface Chessgame {
    board: Board;
    flags: Flags;

    isGameOver: boolean;
    //check whether game is over. 
}
