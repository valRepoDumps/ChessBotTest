import { NO_PIECE, NO_SQUARE, PROMOTION_TARGET_BY_COLOR } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import type { Square, Fen, Color, PromotionTarget, PromotionChoice } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import {  type Chessgame, EMPTY_GAME } from "../../common/Objs/ChessObjs/Chessgame.ts";

import { parseFen, buildFen, colorOf } from "../../common/fenUtils.ts";
import { failure } from "../../api/common/RequestUtils.ts";
import  type { FailureResponse } from "../../api/Objs/ResponseObjs/ResponseObjs.ts";

import {  type PanelBackend,  type PanelHooks, Panel, BUSY_REASON, PanelResponseCode } from "./Panel.ts";
import  type { PanelResponse } from "./common/PanelResponse.ts";
import {  type BoardPanelView,  type PromotionPrompt,  type SquareMark, SQUARE_MARKS } from "../../views/panel_views/BoardPanelView.ts";
import {  type ValidMove,  type InterimMove } from "../../common/Objs/ChessObjs/ChessMove.ts";
import { cloneGame, isPromotionMove } from "../../common/chessUtils.ts";
import { PANEL_NAMES } from "./common/PanelConstants.ts";

import  type { MoveResult } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import  type { TypedHandlers } from "../../common/Handler.ts";
export const CANCELLED_REASON = 'cancelled';   // a cancelled promotion is not an error

// ----- backend and hooks -----
export interface BoardPanelBackend extends PanelBackend {
    /** Read-only, so any number of these can be in flight. */
    getValidMoves(square: Square): Promise<PanelResponse<{ moves: ValidMove[] }>>;
    /** The reply IS the new position. There is no separate push for this move. */
    requestMove(move: InterimMove): Promise<PanelResponse<MoveResult>>;
}

export type BoardAction = 'load-moves' | 'submit-move' | 'load-position' | 'check-game-over';

export interface BoardPanelHooks extends PanelHooks {
    /**
     * Optional override for promotions. Return the piece to promote to, or null to cancel.
     * If missing, the board shows a picker (view.promotion) and waits for 'board-promotion'.
     */
    onPromotionNeeded?(move: { from: Square; to: Square; color: Color }): Promise<PromotionTarget | null>;
    /** The position on screen changed: a move, a load, undo, a new game. */
    onPositionChanged?(game: Chessgame): void;
}

export interface BoardHandlerMap {
    'board-square': { square: Square };
    'board-drag-start': void;
    'board-drop': { from?: Square; to: Square };
    'board-promotion': { piece: PromotionTarget | null };
}


export class BoardPanel extends Panel<BoardPanelHooks, BoardPanelBackend, BoardHandlerMap> {
    readonly type = PANEL_NAMES.BOARD_PANEL_NAME;

    private _game: Chessgame = EMPTY_GAME;
    private _selected: Square | typeof NO_SQUARE = NO_SQUARE;
    private _validMoves: ValidMove[] = [];   // always the moves from _selected, or empty

    // A pawn move waiting for its promotion piece. Also locks the board while it is set.
    private _promotion: {
        from: Square; to: Square; color: Color;
        showPicker: boolean;   // false while a hook decides: locked, nothing to draw
        resolve: (piece: PromotionTarget | null) => void;   // releases makeMove(); never leaves the class
    } | null = null;

    private selectToken = 0;   
    // newest select/clear wins; older move lists are dropped (reads)
    // seperate optoken from selecttoken as selecttoken is for reading. 

    constructor(backend: BoardPanelBackend, hooks: BoardPanelHooks = {}) {
        super(hooks, backend);
    }

    // ===== panel functions =====
    // The board is always on screen and never registered with the PanelManager.
    onOpen(): void {}
    onClose(): void {}

    /** The board is locked while a request or a promotion choice is pending. */
    protected override canStartCall(): boolean {
        return super.canStartCall() && this._promotion === null;
    }

    getView(): BoardPanelView {
        return {
            ...this.baseView(),
            type: PANEL_NAMES.BOARD_PANEL_NAME,
            game: cloneGame(this._game),   // copy, so the renderer can't change the board
            selected: this._selected,
            marks: this.buildMarks(),
            promotion: this.buildPromotionPrompt(),
        };
    }

    // Squares to colour: the selected square and where it can move.
    private buildMarks(): Partial<Record<Square, SquareMark>> {
        const marks: Partial<Record<Square, SquareMark>> = {};
        if (this._selected !== NO_SQUARE) marks[this._selected] = SQUARE_MARKS.SELECTED;
        for (const move of this._validMoves) marks[move.to] = SQUARE_MARKS.MOVE;
        return marks;
    }

    // Plain data only: `resolve` stays inside the class.
    private buildPromotionPrompt(): PromotionPrompt | null {
        const p = this._promotion;
        if (!p || !p.showPicker) return null;   // nothing pending, or a hook is deciding
        return { from: p.from, to: p.to, color: p.color, choices: PROMOTION_TARGET_BY_COLOR[p.color] };
    }

    // ===== updating the board from outside =====
    getGame(): Chessgame { return cloneGame(this._game); }
    getFen(): Fen { return buildFen(this._game.board, this._game.flags); }

    /** Replaces the position. Drops stale writes and reads, and cancels a pending promotion. */
    setGame(game: Chessgame): void {
        const next = cloneGame(game);
        this.invalidateOps();             // in-flight writes belong to the old position
        this.selectToken++;               // late move lists belong to the old position
        this._promotion?.resolve(null);   // releases a waiting makeMove()

        this.update(() => {
            this._game = next;
            this._selected = NO_SQUARE;
            this._validMoves = [];
            this._promotion = null;
        });
        this.emit(h => h.onPositionChanged?.(cloneGame(next)));
    }

    /** Same, from FEN text. A bad FEN is shown as a message and the board stays as it was. */
    setGameFromFen(fen: Fen, isGameOver = false): PanelResponse {
        const position = parseFen(fen);
        if (!position) return this.fail('load-position', `Invalid FEN: "${fen}"`);
        this.setGame({ ...position, isGameOver });
        return { ok: true };
    }

    /** Asks the backend whether the game is over and stores the answer. */
    // async refreshGameOver(): Promise<PanelResponse> {
    //     const r = await this.safely(() => this.backend.isGameOver());
    //     if (!r.ok) return this.fail('check-game-over', r.reason);
    //     this.update(() => { this._game = { ...this._game, isGameOver: r.isGameOver }; });
    //     return { ok: true };
    // }

    // ===== selection and valid moves (reads) =====
    clearSelection(): void {
        this.selectToken++;
        this.update(() => { this._selected = NO_SQUARE; this._validMoves = []; });
    }

    /**
     * Selects a square and loads its moves. Reads never block each other or a move.
     * Squares are only marked if this is still the newest selection when the reply arrives.
     */
    private async select(square: Square): Promise<void> {
        const token = ++this.selectToken;
        this.update(() => { this._selected = square; this._validMoves = []; });   // instant feedback

        const r = await this.safely(() => this.backend.getValidMoves(square));
        if (token !== this.selectToken) return;   // outdated: another piece was selected since

        if (!r.ok) {
            this.fail('load-moves', `Loading moves: ${r.reason}`);
            return;
        }
        this.update(() => { this._validMoves = r.moves; });
    }

    // ===== clicking =====
    private squareClicked(square: Square): void {
        if (!this.canStartCall()) return;   // a move is in progress

        if (this._selected === square) this.clearSelection();
        else if (this._selected !== NO_SQUARE && this._validMoves.some((m) => m.to === square)) {
            void this.makeMove(this._selected, square);
        } else if (this._game.board[square]) void this.select(square);
        else this.clearSelection();
    }

    // ===== moving (writes) =====
    /**
     * Plays a move without selecting anything first. Used by clicks and by outside callers.
     * Pass `promotion` to skip the picker and the hook. The backend still has the final say on legality.
     * Never throws. A cancelled promotion returns failure(CANCELLED_REASON).
     */
    async makeMove(from: Square, to: Square, promotion?: PromotionTarget): Promise<PanelResponse> {
        if (!this.canStartCall()) return failure(BUSY_REASON);

        const piece = this._game.board[from];
        if (from === to || !piece) return failure(`No piece to move on ${from}`);

        this.clearSelection();
        let choice: PromotionChoice = promotion ?? NO_PIECE;

        // promotion === undefined means the caller did not say, so ask if this move needs one.
        if (promotion === undefined && isPromotionMove(this._game, from, to)) {
            const picked = await this.askPromotion(from, to, colorOf(piece));
            if (picked === null) return failure(CANCELLED_REASON);
            if (colorOf(picked) !== colorOf(piece)) {
                return this.fail('submit-move', `Cannot promote to "${picked}"`);
            }
            choice = picked;
        }
        return this.submit({ from, to, promotion: choice });
    }

    private async askPromotion(from: Square, to: Square, color: Color): Promise<PromotionTarget | null> {
        const hook = this.hooks.onPromotionNeeded;

        const r = await this.call('Choosing promotion', async (): Promise<PanelResponse<{ piece: PromotionTarget | null }>> => {
            let resolveAnswer: (piece: PromotionTarget | null) => void = () => {};
            const answer = new Promise<PromotionTarget | null>((resolve) => { resolveAnswer = resolve; });

            this.update(() => {
                this._promotion = { from, to, color, showPicker: !hook, resolve: resolveAnswer };
            });
            try {
                const piece = hook ? await hook({ from, to, color }) : await answer;
                return { ok: true, piece };   // piece === null means cancelled, not an error
            } catch (e) {
                return failure(`Promotion hook failed: ${e}`);   // call() shows this message
            } finally {
                if (this._promotion) this.update(() => { this._promotion = null; });
            }
        });

        if (Panel.isIgnorable(r) || !Panel.isSuccessResponse(r)) return null;
        return r.piece;
    }

    /** The renderer's answer to the picker. `null` cancels. A wrong choice keeps the picker open. */
    private resolvePromotion(piece: PromotionTarget | null): void {
        const pending = this._promotion;
        if (!pending) return;

        const allowed: readonly PromotionTarget[] = PROMOTION_TARGET_BY_COLOR[pending.color];
        if (piece !== null && !allowed.includes(piece)) {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, `Cannot promote to "${piece}"`);
            return;
        }
        this.update(() => { this._promotion = null; });
        pending.resolve(piece);
    }

    private async submit(move: InterimMove): Promise<PanelResponse> {
        const r = await this.call('Moving', () => this.backend.requestMove(move));
        if (Panel.isIgnorable(r)) return failure(r.ok ? 'ignored' : r.reason);
        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.('submit-move', r.reason));   // call() already showed the message
            return r;
        }
        return this.setGameFromFen(r.fen, r.isGameOver);   // the reply IS the new position
    }

    // ===== plumbing =====
    private fail(action: BoardAction, reason: string): FailureResponse {
        this.changeMessage(PanelResponseCode.PANEL_ERROR, reason);
        this.emit(h => h.onActionFailed?.(action, reason));
        return failure(reason);
    }

    /** Shows an error on the board, for failures the game hits outside the board's own calls. */
    showError(reason: string): void {
        this.fail('submit-move', reason);
    }

    /** Runs a backend read. Never throws. */
    private async safely<T extends object>(request: () => Promise<PanelResponse<T>>): Promise<PanelResponse<T>> {
        try { return await request(); }
        catch (e) { return failure(e instanceof Error ? e.message : String(e)); }
    }

    // ===== handlers =====
    readonly handlers: TypedHandlers<BoardHandlerMap> = {
        'board-square': ({ square }) => this.squareClicked(square),
        'board-drag-start': () => {
            if (this._promotion) return;   // no movement while a promotion is pending
            // No render: re-rendering mid-drag cancels the drag. Only state is reset.
            this.selectToken++;
            this._selected = NO_SQUARE;
            this._validMoves = [];
        },
        'board-drop': ({ from, to }) => { if (from) void this.makeMove(from, to); },
        'board-promotion': ({ piece }) => this.resolvePromotion(piece),
    };
}