import type { Board, Flags } from "./ChessConstants.ts";
import { COLORS, NO_ENPASSANT } from "./ChessConstants.ts";

export const EMPTY_POSITION: Position = {
    board: {},
    flags: { turn: COLORS.White, K: false, Q: false, k: false, q: false,
             ep: NO_ENPASSANT, half: 0, full: 1 },
};

/** Everything needed to describe a position. This is all the editor works with. */
export interface Position {
    board: Board;
    flags: Flags;
}

/** A position plus game state that only exists while playing. */
export interface Chessgame extends Position {
    isGameOver: boolean;
}

export const EMPTY_GAME: Chessgame = { ...EMPTY_POSITION, isGameOver: false };