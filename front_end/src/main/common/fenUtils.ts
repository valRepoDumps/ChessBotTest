
import {
  PIECES, COLORS, FILES, RANKS, NO_ENPASSANT,
  type Board, type Color, type File, type Flags, type Piece, type Rank, type Square,
} from './Objs/ChessObjs/ChessConstants.js';
import { isOneOf } from './utils.js';
import { Chessgame } from './Objs/ChessObjs/Chessgame.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

// ---------- small helpers ----------

const square = (file: File, rank: Rank): Square => `${file}${rank}`;

/** Uppercase letter = white, lowercase = black (FEN convention). */
export const colorOf = (piece: Piece): Color => (piece === piece.toUpperCase() ? 'w' : 'b');

export function parseEnPassant(text: string): Flags['ep'] | null {
  if (text === NO_ENPASSANT) return text;
  return /^[a-h][1-8]$/.test(text) ? (text as Square) : null;
}

// ---------- parsing ----------

/** "rnbqkbnr/pppppppp/8/..." -> board, or null if malformed. */
function parsePlacement(placement: string): Board | null {
  const rows = placement.split('/');
  if (rows.length !== RANKS.length) return null;

  const board: Board = {};

  for (let i = 0; i < rows.length; i++) {
    const rank = RANKS[RANKS.length - 1 - i];      // the first row is rank 8
    let fileIndex = 0;

    for (const ch of rows[i]) {
      if (/[1-8]/.test(ch)) { fileIndex += Number(ch); continue; }   // run of empty squares

      if (!isOneOf(PIECES, ch) || fileIndex >= FILES.length) return null;
      board[square(FILES[fileIndex], rank)] = ch;                    // ch is now typed as Piece
      fileIndex++;
    }
    if (fileIndex !== FILES.length) return null;   // row too short or too long
  }

  return board;
}

/** Full FEN string -> board + flags, or null if the FEN is invalid. */
export function parseFen(fen: string): Chessgame | null {
  if (typeof fen !== 'string') return null;

  const [
    placement = '', 
    turn = 'w', 
    castling = '-', 
    epText = NO_ENPASSANT, 
    half = '0', 
    full = '1'
  ] = fen.trim().split(/\s+/);

  const board = parsePlacement(placement);

  const ep = parseEnPassant(epText);

  if (!board || ep === null || !isOneOf(Object.values(COLORS), turn)) return null;

  return {
    board: board,
    flags: {
      turn: COLORS.White,
      K: castling.includes('K'), Q: castling.includes('Q'),
      k: castling.includes('k'), q: castling.includes('q'),
      ep,
      half: Number(half) || 0,
      full: Number(full) || 1,
    },
    isGameOver: false 
    //assume game isnt over. 
  };
}

// ---------- building ----------

export function placementFen(board: Board): string {
  return [...RANKS].reverse().map((rank) => {      // rank 8 first
    let row = '';
    let empty = 0;
    for (const file of FILES) {
      const piece = board[square(file, rank)];
      if (!piece) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += piece;                                // the piece is already its FEN letter
    }
    return row + (empty || '');
  }).join('/');
}

export function buildFen(board: Board, f: Flags): string {
  const castling = (['K', 'Q', 'k', 'q'] as const).filter((c) => f[c]).join('') || '-';
  return `${placementFen(board)} ${f.turn} ${castling} ${f.ep} ${Number(f.half) || 0} ${Number(f.full) || 1}`;
}

// ---------- validation ----------

/** Returns an error string, or null if the editor position is playable.
 *  `f.ep` is the raw text from the input, so it is a plain string here. */
export function validateSetup(board: Board, f: { ep?: string }): string | null {
  const pieces = Object.values(board);
  for (const king of ['K', 'k'] as const) {
    if (pieces.filter((p) => p === king).length !== 1) return `Each side needs exactly one king ('${king}' count is wrong)`;
  }

  const pawnOnBackRank = Object.entries(board)
    .some(([sq, piece]) => (piece === 'P' || piece === 'p') && (sq.endsWith('1') || sq.endsWith('8')));
  if (pawnOnBackRank) return 'Pawns cannot sit on rank 1 or 8';

  const ep = (f.ep ?? '').trim() || NO_ENPASSANT;
  if (ep !== NO_ENPASSANT && !/^[a-h][36]$/.test(ep)) return 'En passant must be "-" or a square on rank 3 or 6';
  return null;
}