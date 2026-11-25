// Runtime lists first, types derived from them, so values and types can't drift apart.
export const COLORS = {
  White: 'w',
  Black: 'b',
} as const;

export type Color = typeof COLORS[keyof typeof COLORS];   // 'w' | 'b'

export const PIECES = ['K', 'Q', 'R', 'B', 'N', 'P', 'k', 'q', 'r', 'b', 'n', 'p'] as const;
export type Piece = typeof PIECES[number];

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type File = typeof FILES[number];

export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
export type Rank = typeof RANKS[number];

export type Square = `${File}${Rank}`;                 // 'e4'

// Partial: a board only has entries for occupied squares.
export type Board = Partial<Record<Square, Piece>>;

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
