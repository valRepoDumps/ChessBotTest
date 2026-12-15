import { describe, it, expect, vi } from "vitest";
import { EditorPanel, ERASE_TOOL, NO_TOOL, EDIT_HINT, type EditorPanelBackend } from "../EditorPanel.ts";
import { PanelResponseCode } from "../Panel.ts";
import { START_FEN, EMPTY_FEN, parseFen, buildFen, clonePosition } from "../../../common/fenUtils.ts";
import type { Square, Fen } from "../../../common/Objs/ChessObjs/ChessConstants.ts";
import { flush, deferred } from "./panelTestUtils.ts";

// ----- helpers -----
const sq = (s: string) => s as Square;
const start = () => parseFen(START_FEN)!;
const PAWN = start().board[sq('e2')]!;   // a real piece taken from the start position

function makeBackend() {
    return {
        getCurrentGame: vi.fn(async () => ({ ok: true as const, ...clonePosition(start()) })),
    } satisfies EditorPanelBackend;
}

function makeHooks() {
    return {
        onActionFailed: vi.fn(),
        onPositionPushed: vi.fn(),
        onDraftChanged: vi.fn(),
        onToolChanged: vi.fn(),
    };
}

async function openPanel(backend = makeBackend(), hooks = makeHooks()) {
    const panel = new EditorPanel(backend, hooks);
    panel.onOpen();
    await flush();
    return { panel, backend, hooks };
}

const board = (panel: EditorPanel) => panel.getView().position.board as Record<string, unknown>;

// ----- opening -----
describe('EditorPanel open', () => {
    it('copies the current game into the draft and shows the edit hint', async () => {
        const { panel } = await openPanel();
        const view = panel.getView();

        expect(view.isLoaded).toBe(true);
        expect(view.fenText).toBe(buildFen(start().board, start().flags));
        expect(view.message).toEqual({ type: PanelResponseCode.PANEL_INFO, text: EDIT_HINT });
        expect(view.tool).toBe(NO_TOOL);
    });

    it('is not loaded while the backend has not answered', () => {
        const backend = makeBackend();
        backend.getCurrentGame.mockReturnValueOnce(deferred<any>().promise);
        const panel = new EditorPanel(backend);
        panel.onOpen();
        expect(panel.getView().isLoaded).toBe(false);
    });

    it('stays unloaded and reports the failure when loading fails', async () => {
        const backend = makeBackend();
        backend.getCurrentGame.mockResolvedValueOnce({ ok: false, reason: 'no game' } as any);
        const { panel, hooks } = await openPanel(backend);

        expect(panel.getView().isLoaded).toBe(false);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('load-position', 'no game');
    });

    it('drops edits and the tool from the last time it was open', async () => {
        const { panel, backend } = await openPanel();
        panel.handlers['editor-change-tool']({ tool: ERASE_TOOL });
        panel.handlers['editor-square-click']({ square: sq('e2') });
        panel.onClose();

        panel.onOpen();
        await flush();

        expect(backend.getCurrentGame).toHaveBeenCalledTimes(2);
        expect(board(panel)['e2']).toBeTruthy();
        expect(panel.getView().tool).toBe(NO_TOOL);
    });

    it('ignores a late load that arrives after the panel was closed', async () => {
        const d = deferred<any>();
        const backend = makeBackend();
        backend.getCurrentGame.mockReturnValueOnce(d.promise);
        const panel = new EditorPanel(backend);

        panel.onOpen();
        panel.onClose();
        d.resolve({ ok: true, ...start() });
        await flush();

        expect(panel.getView().isLoaded).toBe(false);
    });

    it('reloads from the game on "editor-reload", discarding edits', async () => {
        const { panel, backend } = await openPanel();
        panel.handlers['editor-clear']();
        expect(Object.keys(board(panel))).toHaveLength(0);

        panel.handlers['editor-reload']();
        await flush();

        expect(backend.getCurrentGame).toHaveBeenCalledTimes(2);
        expect(board(panel)['e2']).toBeTruthy();
    });
});

// ----- tools -----
describe('EditorPanel tools', () => {
    it('selects a tool, and deselects it when chosen again', async () => {
        const { panel, hooks } = await openPanel();

        panel.handlers['editor-change-tool']({ tool: PAWN });
        expect(panel.getView().tool).toBe(PAWN);
        expect(hooks.onToolChanged).toHaveBeenLastCalledWith(PAWN);

        panel.handlers['editor-change-tool']({ tool: PAWN });
        expect(panel.getView().tool).toBe(NO_TOOL);
        expect(hooks.onToolChanged).toHaveBeenLastCalledWith(NO_TOOL);
    });

    it('switches directly from one tool to another', async () => {
        const { panel } = await openPanel();
        panel.handlers['editor-change-tool']({ tool: PAWN });
        panel.handlers['editor-change-tool']({ tool: ERASE_TOOL });
        expect(panel.getView().tool).toBe(ERASE_TOOL);
    });
});

// ----- editing squares -----
describe('EditorPanel square clicks', () => {
    it('does nothing with no tool selected', async () => {
        const { panel, hooks } = await openPanel();
        panel.handlers['editor-square-click']({ square: sq('e4') });

        expect(board(panel)['e4']).toBeUndefined();
        expect(hooks.onDraftChanged).not.toHaveBeenCalled();
    });

    it('places a piece on an empty square and tells the hook', async () => {
        const { panel, hooks } = await openPanel();
        panel.handlers['editor-change-tool']({ tool: PAWN });
        panel.handlers['editor-square-click']({ square: sq('e4') });

        expect(board(panel)['e4']).toBe(PAWN);
        expect(hooks.onDraftChanged).toHaveBeenCalledTimes(1);
        expect((hooks.onDraftChanged.mock.calls[0][0] as any).board['e4']).toBe(PAWN);
    });

    it('removes the piece when the same piece is clicked again', async () => {
        const { panel } = await openPanel();
        panel.handlers['editor-change-tool']({ tool: PAWN });
        panel.handlers['editor-square-click']({ square: sq('e4') });
        panel.handlers['editor-square-click']({ square: sq('e4') });

        expect(board(panel)['e4']).toBeUndefined();
    });

    it('erases any piece with the erase tool', async () => {
        const { panel } = await openPanel();
        panel.handlers['editor-change-tool']({ tool: ERASE_TOOL });
        panel.handlers['editor-square-click']({ square: sq('e2') });

        expect(board(panel)['e2']).toBeUndefined();
    });

    it('does not edit the draft before it is loaded', () => {
        const backend = makeBackend();
        backend.getCurrentGame.mockReturnValueOnce(deferred<any>().promise);
        const hooks = makeHooks();
        const panel = new EditorPanel(backend, hooks);
        panel.onOpen();

        panel.handlers['editor-change-tool']({ tool: PAWN });
        panel.handlers['editor-square-click']({ square: sq('e4') });
        expect(hooks.onDraftChanged).not.toHaveBeenCalled();
    });

    it('ignores edits while a request is in flight', async () => {
        const { panel, backend, hooks } = await openPanel();
        backend.getCurrentGame.mockReturnValueOnce(deferred<any>().promise);

        panel.handlers['editor-reload']();            // now busy
        panel.handlers['editor-change-tool']({ tool: PAWN });
        panel.handlers['editor-square-click']({ square: sq('e4') });

        expect(hooks.onDraftChanged).not.toHaveBeenCalled();
    });

    it('does not let the renderer change the draft through the view', async () => {
        const { panel } = await openPanel();
        delete (panel.getView().position.board as any)[sq('e2')];
        expect(board(panel)['e2']).toBeTruthy();
    });
});

// ----- flags -----
describe('EditorPanel flags', () => {
    it('merges a flag patch into the draft flags', async () => {
        const { panel, hooks } = await openPanel();
        const key = Object.keys(start().flags)[0];   // any real flag; the value is a sentinel

        panel.handlers['editor-flags']({ flags: { [key]: 'changed' } as any });

        expect((panel.getView().position.flags as any)[key]).toBe('changed');
        expect(hooks.onDraftChanged).toHaveBeenCalledTimes(1);
    });
});

// ----- FEN -----
describe('EditorPanel FEN', () => {
    it('"editor-clear" empties the board', async () => {
        const { panel } = await openPanel();
        panel.handlers['editor-clear']();
        expect(Object.keys(board(panel))).toHaveLength(0);
        expect(panel.getView().fenText).toBe(buildFen(parseFen(EMPTY_FEN)!.board, parseFen(EMPTY_FEN)!.flags));
    });

    it('"editor-initial" restores the start position', async () => {
        const { panel } = await openPanel();
        panel.handlers['editor-clear']();
        panel.handlers['editor-initial']();
        expect(board(panel)['e2']).toBeTruthy();
        expect(board(panel)['e1']).toBeTruthy();
    });

    it('"editor-apply-fen" loads a valid FEN', async () => {
        const { panel, hooks } = await openPanel();
        panel.handlers['editor-apply-fen']({ fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1' as Fen });

        expect(Object.keys(board(panel))).toHaveLength(2);
        expect(hooks.onDraftChanged).toHaveBeenCalledTimes(1);
    });

    it('shows "Invalid FEN" and keeps the draft when the FEN is bad', async () => {
        const { panel, hooks } = await openPanel();
        const before = panel.getView().fenText;

        panel.handlers['editor-apply-fen']({ fen: 'this is not a fen' as Fen });

        expect(panel.getView().message).toEqual({ type: PanelResponseCode.PANEL_ERROR, text: 'Invalid FEN' });
        expect(panel.getView().fenText).toBe(before);
        expect(hooks.onDraftChanged).not.toHaveBeenCalled();
    });
});

// ----- pushing -----
describe('EditorPanel push', () => {
    it('hands a copy of a valid draft to the hook and keeps the draft', async () => {
        const { panel, hooks } = await openPanel();
        panel.handlers['editor-push']();

        expect(hooks.onPositionPushed).toHaveBeenCalledTimes(1);
        const pushed = hooks.onPositionPushed.mock.calls[0][0] as any;
        expect(pushed).toEqual(panel.getView().position);

        pushed.board[sq('e2')] = undefined;            // mutating the copy must not touch the draft
        expect(board(panel)['e2']).toBeTruthy();
    });

    it('shows the validation error and does not push an invalid setup', async () => {
        const { panel, hooks } = await openPanel();
        panel.handlers['editor-clear']();              // no kings: validateSetup should reject it
        panel.handlers['editor-push']();

        expect(hooks.onPositionPushed).not.toHaveBeenCalled();
        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_ERROR);
        expect(panel.getView().message.text).not.toBe('');
    });

    it('does nothing before the draft is loaded', () => {
        const backend = makeBackend();
        backend.getCurrentGame.mockReturnValueOnce(deferred<any>().promise);
        const hooks = makeHooks();
        const panel = new EditorPanel(backend, hooks);
        panel.onOpen();

        panel.handlers['editor-push']();
        expect(hooks.onPositionPushed).not.toHaveBeenCalled();
    });
});

// ----- misc -----
describe('EditorPanel misc', () => {
    it('works with no hooks given', async () => {
        const panel = new EditorPanel(makeBackend());
        panel.onOpen();
        await flush();
        panel.handlers['editor-change-tool']({ tool: PAWN });
        panel.handlers['editor-square-click']({ square: sq('e4') });
        panel.handlers['editor-push']();
        expect(board(panel)['e4']).toBe(PAWN);
    });
});