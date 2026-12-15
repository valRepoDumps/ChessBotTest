// Runtime lists first, types derived from them, so values and types can't drift apart.
export const COLORS = {
  White: 'w',
  Black: 'b'
} as const;

export const NO_COLOR = null
export type Color = typeof COLORS[keyof typeof COLORS];   // 'w' | 'b'

export const PIECES = {
  WHITE_QUEEN: 'Q', 
  WHITE_ROOK:'R', 
  WHITE_BISHOP:'B', 
  WHITE_KNIGHT:'N', 
  WHITE_KING: 'K',
  WHITE_PAWN: 'P',

  BLACK_QUEEN: 'q', 
  BLACK_ROOK:'r', 
  BLACK_BISHOP:'b', 
  BLACK_KNIGHT:'n',
  BLACK_KING: 'k',
  BLACK_PAWN: 'p'
} as const;

export type Piece = typeof PIECES[keyof typeof PIECES];
export const PIECES_BY_COLOR = {
    [COLORS.White]: [PIECES.WHITE_QUEEN, PIECES.WHITE_ROOK, PIECES.WHITE_BISHOP, PIECES.WHITE_KNIGHT, PIECES.WHITE_KING, PIECES.WHITE_PAWN],
    [COLORS.Black]: [PIECES.BLACK_QUEEN, PIECES.BLACK_ROOK, PIECES.BLACK_BISHOP, PIECES.BLACK_KNIGHT, PIECES.BLACK_KING, PIECES.BLACK_PAWN],
} 
export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type File = typeof FILES[number];

export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
export type Rank = typeof RANKS[number];

export const PROMOTION_TARGET_BY_COLOR = {
    [COLORS.White]: [PIECES.WHITE_QUEEN, PIECES.WHITE_ROOK, PIECES.WHITE_BISHOP, PIECES.WHITE_KNIGHT],
    [COLORS.Black]: [PIECES.BLACK_QUEEN,  PIECES.BLACK_ROOK,  PIECES.BLACK_BISHOP,  PIECES.BLACK_KNIGHT],
} as const;

export const ALL_PROMOTION_TARGET = [
  ...PROMOTION_TARGET_BY_COLOR[COLORS.White],
  ...PROMOTION_TARGET_BY_COLOR[COLORS.Black],
 ] as const;
export type PromotionTarget = typeof ALL_PROMOTION_TARGET[number];

export type PromotionChoice = PromotionTarget | typeof NO_PIECE;   // NO_PIECE = not a promotion

export const PROMOTION_RANK = { [COLORS.White]: RANKS[7], [COLORS.Black]: RANKS[0] } as const;
export const DEFAULT_PROMOTION = { [COLORS.White]: 'Q', [COLORS.Black]: 'q' } as const;
export const NO_PROMOTION = '';

export type Square = `${File}${Rank}`;                 // 'e4'
export const NO_SQUARE = null;

// Partial: a board only has entries for occupied squares.
export type Board = Partial<Record<Square, Piece>>;

export const NO_CASTLING = '-';

export type Fen = string;
export const NO_ENPASSANT = '-';
export const NO_PIECE = '';

// Editor flag fields, kept as the raw values the inputs hold.
export interface Flags {
  turn: Color;
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
  ep: Square | typeof NO_ENPASSANT;
  half: number | string;   // string while typed in an input, number from a parsed FEN
  full: number | string;
}

export interface MoveResult {
    fen: Fen;
    isGameOver: boolean;
}

export const GAME_RESULTS = { WHITE: 'w', BLACK: 'b', DRAW: 'draw', RUNNING: 'indeterminate' } as const;
export type GameResult = typeof GAME_RESULTS[keyof typeof GAME_RESULTS];