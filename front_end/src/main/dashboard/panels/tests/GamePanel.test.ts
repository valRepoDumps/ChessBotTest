import { describe, it, expect, vi } from "vitest";
import { BoardPanel, CANCELLED_REASON, type BoardPanelBackend } from "../GamePanel.ts";
import { BUSY_REASON, PanelResponseCode } from "../Panel.ts";
import { START_FEN, colorOf } from "../../../common/fenUtils.ts";
import { NO_PIECE, NO_SQUARE, PROMOTION_TARGET_BY_COLOR } from "../../../common/Objs/ChessObjs/ChessConstants.ts";
import type { Square, Fen, PromotionTarget } from "../../../common/Objs/ChessObjs/ChessConstants.ts";
import { SQUARE_MARKS } from "../../../views/panel_views/BoardPanelView.ts";
import { flush, deferred } from "./panelTestUtils.ts";

// ----- helpers -----
const sq = (s: string) => s as Square;
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1' as Fen;
const PROMO_FEN = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1' as Fen;
const AFTER_PROMO_FEN = 'Q3k3/8/8/8/8/8/8/4K3 b - - 0 1' as Fen;

const moves = (...targets: string[]) => ({ ok: true as const, moves: targets.map((to) => ({ to })) as any });

function makeBackend() {
    return {
        getValidMoves: vi.fn(async (_s: Square) => moves('e3', 'e4')),
        requestMove: vi.fn(async (_m: any) => ({ ok: true as const, fen: AFTER_E4, isGameOver: false }) as any),
    } satisfies BoardPanelBackend;
}

function makeHooks() {
    return {
        onActionFailed: vi.fn(),
        onPositionChanged: vi.fn(),
        onPromotionNeeded: undefined as any,
    };
}

function makePanel(fen: Fen = START_FEN, backend = makeBackend(), hooks: any = makeHooks()) {
    const panel = new BoardPanel(backend, hooks);
    panel.setGameFromFen(fen);
    hooks.onPositionChanged?.mockClear?.();
    return { panel, backend, hooks };
}

/** Clicks a square and waits for its valid moves to load. */
async function click(panel: BoardPanel, square: string) {
    panel.handlers['board-square']({ square: sq(square) });
    await flush();
}

/** The promotion pieces of the colour that owns the pawn on a7 in PROMO_FEN. */
function promotionSetup() {
    const ctx = makePanel(PROMO_FEN);
    const pawn = ctx.panel.getGame().board[sq('a7')]!;
    const color = colorOf(pawn);
    const choices = PROMOTION_TARGET_BY_COLOR[color] as readonly PromotionTarget[];
    const otherColor = Object.keys(PROMOTION_TARGET_BY_COLOR).find((c) => c !== color)!;
    const wrongPiece = (PROMOTION_TARGET_BY_COLOR as any)[otherColor][0] as PromotionTarget;
    ctx.backend.requestMove.mockResolvedValue({ ok: true, fen: AFTER_PROMO_FEN, isGameOver: false });
    return { ...ctx, color, choice: choices[0], wrongPiece };
}

// ----- setting the position -----
describe('BoardPanel setGameFromFen', () => {
    it('loads a valid FEN and fires onPositionChanged', () => {
        const { panel, hooks } = makePanel();
        hooks.onPositionChanged.mockClear();

        const r = panel.setGameFromFen(AFTER_E4);

        expect(r.ok).toBe(true);
        expect(panel.getGame().board[sq('e4')]).toBeTruthy();
        expect(panel.getGame().board[sq('e2')]).toBeUndefined();
        expect(hooks.onPositionChanged).toHaveBeenCalledTimes(1);
    });

    it('stores the game-over flag', () => {
        const { panel } = makePanel();
        panel.setGameFromFen(AFTER_E4, true);
        expect(panel.getGame().isGameOver).toBe(true);
    });

    it('rejects a bad FEN, keeps the board and shows an error', () => {
        const { panel, hooks } = makePanel();
        const before = panel.getFen();

        const r = panel.setGameFromFen('garbage' as Fen);

        expect(r.ok).toBe(false);
        expect(panel.getFen()).toBe(before);
        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_ERROR);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('load-position', expect.stringContaining('garbage'));
    });

    it('returns copies, so callers cannot change the board', () => {
        const { panel } = makePanel();
        delete (panel.getGame().board as any)[sq('e2')];
        delete (panel.getView().game.board as any)[sq('e2')];
        expect(panel.getGame().board[sq('e2')]).toBeTruthy();
    });

    it('clears the selection', async () => {
        const { panel } = makePanel();
        await click(panel, 'e2');
        panel.setGameFromFen(START_FEN);

        expect(panel.getView().selected).toBe(NO_SQUARE);
        expect(panel.getView().marks).toEqual({});
    });
});

// ----- selecting -----
describe('BoardPanel selection', () => {
    it('selects a piece and marks it and its valid moves', async () => {
        const { panel, backend } = makePanel();
        await click(panel, 'e2');

        expect(backend.getValidMoves).toHaveBeenCalledWith('e2');
        const view = panel.getView();
        expect(view.selected).toBe('e2');
        expect(view.marks).toEqual({
            e2: SQUARE_MARKS.SELECTED,
            e3: SQUARE_MARKS.MOVE,
            e4: SQUARE_MARKS.MOVE,
        });
    });

    it('clears the selection when the selected square is clicked again', async () => {
        const { panel } = makePanel();
        await click(panel, 'e2');
        await click(panel, 'e2');
        expect(panel.getView().selected).toBe(NO_SQUARE);
    });

    it('clears the selection when an empty, non-target square is clicked', async () => {
        const { panel } = makePanel();
        await click(panel, 'e2');
        await click(panel, 'a5');
        expect(panel.getView().selected).toBe(NO_SQUARE);
        expect(panel.getView().marks).toEqual({});
    });

    it('switches the selection to another piece', async () => {
        const { panel, backend } = makePanel();
        backend.getValidMoves.mockResolvedValueOnce(moves('e3', 'e4')).mockResolvedValueOnce(moves('d3', 'd4'));
        await click(panel, 'e2');
        await click(panel, 'd2');

        expect(panel.getView().selected).toBe('d2');
        expect(Object.keys(panel.getView().marks).sort()).toEqual(['d2', 'd3', 'd4']);
    });

    it('shows an error and no move marks when loading moves fails', async () => {
        const { panel, backend, hooks } = makePanel();
        backend.getValidMoves.mockResolvedValueOnce({ ok: false, reason: 'engine down' } as any);
        await click(panel, 'e2');

        expect(panel.getView().message.text).toBe('Loading moves: engine down');
        expect(hooks.onActionFailed).toHaveBeenCalledWith('load-moves', 'Loading moves: engine down');
        expect(panel.getView().marks).toEqual({ e2: SQUARE_MARKS.SELECTED });
    });

    it('drops an outdated move list when another piece was selected meanwhile', async () => {
        const { panel, backend } = makePanel();
        const slow = deferred<any>();
        backend.getValidMoves.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(moves('d3', 'd4'));

        panel.handlers['board-square']({ square: sq('e2') });   // reply still pending
        await click(panel, 'd2');
        slow.resolve(moves('e3', 'e4'));
        await flush();

        expect(panel.getView().selected).toBe('d2');
        expect(Object.keys(panel.getView().marks).sort()).toEqual(['d2', 'd3', 'd4']);
    });

    it('clearSelection removes selection and marks', async () => {
        const { panel } = makePanel();
        await click(panel, 'e2');
        panel.clearSelection();
        expect(panel.getView().selected).toBe(NO_SQUARE);
        expect(panel.getView().marks).toEqual({});
    });
});

// ----- moving -----
describe('BoardPanel moving', () => {
    it('plays a move by clicking a piece, then a valid target', async () => {
        const { panel, backend } = makePanel();
        await click(panel, 'e2');
        await click(panel, 'e4');

        expect(backend.requestMove).toHaveBeenCalledWith({ from: 'e2', to: 'e4', promotion: NO_PIECE });
        expect(panel.getGame().board[sq('e4')]).toBeTruthy();
        expect(panel.getGame().board[sq('e2')]).toBeUndefined();
        expect(panel.getView().selected).toBe(NO_SQUARE);
    });

    it('fires onPositionChanged with the new position', async () => {
        const { panel, hooks } = makePanel();
        await click(panel, 'e2');
        await click(panel, 'e4');

        expect(hooks.onPositionChanged).toHaveBeenCalledTimes(1);
        expect((hooks.onPositionChanged.mock.calls[0][0] as any).board['e4']).toBeTruthy();
    });

    it('keeps the board and reports the failure when the backend refuses', async () => {
        const { panel, backend, hooks } = makePanel();
        backend.requestMove.mockResolvedValueOnce({ ok: false, reason: 'illegal' } as any);
        await click(panel, 'e2');
        await click(panel, 'e4');

        expect(panel.getGame().board[sq('e2')]).toBeTruthy();
        expect(hooks.onActionFailed).toHaveBeenCalledWith('submit-move', 'illegal');
    });

    it('makeMove fails when there is no piece on the origin square', async () => {
        const { panel, backend } = makePanel();
        const r = await panel.makeMove(sq('e4'), sq('e5'));

        expect(r.ok).toBe(false);
        expect(backend.requestMove).not.toHaveBeenCalled();
    });

    it('makeMove fails when origin and target are the same', async () => {
        const { panel, backend } = makePanel();
        const r = await panel.makeMove(sq('e2'), sq('e2'));

        expect(r.ok).toBe(false);
        expect(backend.requestMove).not.toHaveBeenCalled();
    });

    it('makeMove works without selecting first', async () => {
        const { panel, backend } = makePanel();
        const r = await panel.makeMove(sq('e2'), sq('e4'));

        expect(r.ok).toBe(true);
        expect(backend.requestMove).toHaveBeenCalledTimes(1);
    });

    it('locks the board while a move is in flight', async () => {
        const { panel, backend } = makePanel();
        const slow = deferred<any>();
        await click(panel, 'e2');
        backend.requestMove.mockReturnValueOnce(slow.promise);
        await click(panel, 'e4');                               // move now in flight

        await click(panel, 'd2');                               // ignored
        expect(backend.getValidMoves).toHaveBeenCalledTimes(1);

        const second = await panel.makeMove(sq('d2'), sq('d4'));
        expect(second).toEqual({ ok: false, reason: BUSY_REASON });

        slow.resolve({ ok: true, fen: AFTER_E4, isGameOver: false });
        await flush();
        expect(panel.getGame().board[sq('e4')]).toBeTruthy();
    });

    it('drops a late move reply after setGame replaced the position', async () => {
        const { panel, backend } = makePanel();
        const slow = deferred<any>();
        backend.requestMove.mockReturnValueOnce(slow.promise);

        const pending = panel.makeMove(sq('e2'), sq('e4'));
        panel.setGameFromFen(START_FEN);
        slow.resolve({ ok: true, fen: AFTER_E4, isGameOver: false });
        const r = await pending;

        expect(r.ok).toBe(false);
        expect(panel.getGame().board[sq('e2')]).toBeTruthy();   // still the fresh start position
    });
});

// ----- promotion -----
describe('BoardPanel promotion', () => {
    it('asks the hook and sends the piece it returns', async () => {
        const { panel, backend, hooks, color, choice } = promotionSetup();
        hooks.onPromotionNeeded = vi.fn(async () => choice);

        const r = await panel.makeMove(sq('a7'), sq('a8'));

        expect(hooks.onPromotionNeeded).toHaveBeenCalledWith({ from: 'a7', to: 'a8', color });
        expect(backend.requestMove).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: choice });
        expect(r.ok).toBe(true);
    });

    it('cancels without a request when the hook returns null', async () => {
        const { panel, backend, hooks } = promotionSetup();
        hooks.onPromotionNeeded = vi.fn(async () => null);

        const r = await panel.makeMove(sq('a7'), sq('a8'));

        expect(r).toEqual({ ok: false, reason: CANCELLED_REASON });
        expect(backend.requestMove).not.toHaveBeenCalled();
        expect(panel.getView().promotion).toBeNull();
    });

    it('rejects a hook that returns a piece of the wrong colour', async () => {
        const { panel, backend, hooks, wrongPiece } = promotionSetup();
        hooks.onPromotionNeeded = vi.fn(async () => wrongPiece);

        const r = await panel.makeMove(sq('a7'), sq('a8'));

        expect(r.ok).toBe(false);
        expect(backend.requestMove).not.toHaveBeenCalled();
    });

    it('skips the hook when the caller passes the piece', async () => {
        const { panel, backend, hooks, choice } = promotionSetup();
        hooks.onPromotionNeeded = vi.fn(async () => null);

        await panel.makeMove(sq('a7'), sq('a8'), choice);

        expect(hooks.onPromotionNeeded).not.toHaveBeenCalled();
        expect(backend.requestMove).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: choice });
    });

    it('shows a picker when there is no hook, and waits for "board-promotion"', async () => {
        const { panel, backend, color, choice } = promotionSetup();

        const pending = panel.makeMove(sq('a7'), sq('a8'));
        await flush();

        const prompt = panel.getView().promotion!;
        expect(prompt).toMatchObject({ from: 'a7', to: 'a8', color });
        expect(prompt.choices).toContain(choice);
        expect(backend.requestMove).not.toHaveBeenCalled();

        panel.handlers['board-promotion']({ piece: choice });
        const r = await pending;

        expect(r.ok).toBe(true);
        expect(backend.requestMove).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: choice });
        expect(panel.getView().promotion).toBeNull();
    });

    it('cancels the picker with piece: null', async () => {
        const { panel, backend } = promotionSetup();

        const pending = panel.makeMove(sq('a7'), sq('a8'));
        await flush();
        panel.handlers['board-promotion']({ piece: null });

        expect(await pending).toEqual({ ok: false, reason: CANCELLED_REASON });
        expect(backend.requestMove).not.toHaveBeenCalled();
    });

    it('keeps the picker open and shows an error for a wrong-colour choice', async () => {
        const { panel, wrongPiece, choice } = promotionSetup();

        const pending = panel.makeMove(sq('a7'), sq('a8'));
        await flush();
        panel.handlers['board-promotion']({ piece: wrongPiece });

        expect(panel.getView().promotion).not.toBeNull();
        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_ERROR);

        panel.handlers['board-promotion']({ piece: choice });   // a right choice still works
        expect((await pending).ok).toBe(true);
    });

    it('locks the board while the picker is open', async () => {
        const { panel, backend } = promotionSetup();

        const pending = panel.makeMove(sq('a7'), sq('a8'));
        await flush();
        await click(panel, 'e1');

        expect(backend.getValidMoves).not.toHaveBeenCalled();
        expect(await panel.makeMove(sq('e1'), sq('e2'))).toEqual({ ok: false, reason: BUSY_REASON });

        panel.handlers['board-promotion']({ piece: null });
        await pending;
    });

    it('cancels a pending promotion when the position is replaced', async () => {
        const { panel, backend } = promotionSetup();

        const pending = panel.makeMove(sq('a7'), sq('a8'));
        await flush();
        panel.setGameFromFen(START_FEN);

        expect(await pending).toEqual({ ok: false, reason: CANCELLED_REASON });
        expect(panel.getView().promotion).toBeNull();
        expect(backend.requestMove).not.toHaveBeenCalled();
    });

    it('ignores "board-promotion" when nothing is pending', () => {
        const { panel } = makePanel();
        expect(() => panel.handlers['board-promotion']({ piece: null })).not.toThrow();
    });
});

// ----- dragging -----
describe('BoardPanel drag and drop', () => {
    it('drag-start resets the selection without re-rendering', async () => {
        const { panel } = makePanel();
        await click(panel, 'e2');
        const revision = panel.currentRevision;

        panel.handlers['board-drag-start']();

        expect(panel.currentRevision).toBe(revision);   // a render here would cancel the drag
        expect(panel.getView().selected).toBe(NO_SQUARE);
    });

    it('drop plays the move', async () => {
        const { panel, backend } = makePanel();
        panel.handlers['board-drop']({ from: sq('e2'), to: sq('e4') });
        await flush();

        expect(backend.requestMove).toHaveBeenCalledWith({ from: 'e2', to: 'e4', promotion: NO_PIECE });
    });

    it('drop without an origin does nothing', async () => {
        const { panel, backend } = makePanel();
        panel.handlers['board-drop']({ to: sq('e4') });
        await flush();
        expect(backend.requestMove).not.toHaveBeenCalled();
    });

    it('drag-start does nothing while a promotion is pending', async () => {
        const { panel } = promotionSetup();
        const pending = panel.makeMove(sq('a7'), sq('a8'));
        await flush();

        panel.handlers['board-drag-start']();
        expect(panel.getView().promotion).not.toBeNull();

        panel.handlers['board-promotion']({ piece: null });
        await pending;
    });
});

// ----- errors from outside -----
describe('BoardPanel showError', () => {
    it('shows the message and fires onActionFailed', () => {
        const { panel, hooks } = makePanel();
        panel.showError('engine crashed');

        expect(panel.getView().message).toEqual({ type: PanelResponseCode.PANEL_ERROR, text: 'engine crashed' });
        expect(hooks.onActionFailed).toHaveBeenCalledWith('submit-move', 'engine crashed');
    });

    it('works with no hooks given', () => {
        const panel = new BoardPanel(makeBackend());
        expect(() => panel.setGameFromFen(START_FEN)).not.toThrow();
        expect(() => panel.showError('x')).not.toThrow();
    });
});