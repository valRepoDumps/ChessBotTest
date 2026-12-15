import  type { Chessgame } from "./Objs/ChessObjs/Chessgame.ts";
import {  type Square, PROMOTION_RANK,  type Color, COLORS, type  Piece, PIECES_BY_COLOR, PIECES } from "./Objs/ChessObjs/ChessConstants.ts";

export function colorOf(piece: Piece): Color {
    return (PIECES_BY_COLOR[COLORS.White] as readonly Piece[]).includes(piece)
        ? COLORS.White
        : COLORS.Black;
}

export function isPromotionMove(game: Chessgame, from: Square, to: Square): boolean {
    const piece = game.board[from];
    if (piece !== PIECES.BLACK_PAWN && piece !== PIECES.WHITE_PAWN) return false;

    return to.endsWith(PROMOTION_RANK[colorOf(piece)]);
}

export function cloneGame(g: Chessgame): Chessgame {
    return ({ board: { ...g.board }, flags: { ...g.flags }, isGameOver: g.isGameOver });
}