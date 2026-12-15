import type { BrowserWindow } from "electron";

import { api } from "../../api/api.ts";
import { ResponseType } from "../../api/Objs/ResponseObjs/ResponseType.ts";
import { isGameOver, isUpdateBoard } from "../../api/Objs/ResponseObjs/ResponseObjs.ts";

import type { UpdateBoardReply } from "../../api/Objs/ResponseObjs/ResponseObjs.ts";

import { onBackendPush } from "../../state.ts";
import { initIpc, sendView } from "../../ipc.ts";

import { buildFen } from "../../common/fenUtils.ts";
import  type { TypedHandlers } from "../../common/Handler.ts";

import { PANEL_NAMES } from "../panels/common/PanelConstants.ts";
import  { BoardPanel } from "../panels/GamePanel.ts";
import { PanelManager } from "../panels/PanelManager.ts";
import { EnginePanel } from "../panels/EnginePanel.ts";
import  type { EnginePanelEngineSide } from "../panels/EnginePanel.ts";
import { EditorPanel } from "../panels/EditorPanel.ts";
import { ProfilePanel } from "../panels/ProfilePanel.ts";
import { SavesPanel } from "../panels/SavesPanel.ts";
import { App } from "../app.ts";
import {createBackends} from "../panels/common/adapter.ts"
/** Intents the game itself offers (not owned by any panel). */
export interface GameHandlerMap {
    undo: void;
}

export function createGame(win: BrowserWindow): App {
    // ----- state that belongs to no panel -----
    let computerSide: EnginePanelEngineSide = null;   // null = computer off. The backend never stores it.
    let computerThinking = false;

    // Assigned below. Closures only read them when they run.
    let board!: BoardPanel;
    let panels!: PanelManager;

    // ----- the one way a board-changing reply reaches the board -----
    const applyBoardReply = (r: UpdateBoardReply): void => {
        board.setGameFromFen(r.fen, isGameOver(r));   // fires onPositionChanged
    };

    // ----- the computer's turn: checked after every position change -----
    async function maybePlayComputer(): Promise<void> {
        const side = computerSide;
        if (side === null || computerThinking) return;

        const game = board.getGame();
        if (game.isGameOver || game.flags.turn !== side) return;

        computerThinking = true;
        try {
            const r = await api.requestComputerMove({ computer_side: side });
            if (r.ok) applyBoardReply(r);
            else board.showError(`Computer move: ${r.reason}`);
        } finally {
            computerThinking = false;   // always released, so a failure can't freeze the computer
        }
    }

    // ----- backends (API -> panel types), then panels -----
    const backends = createBackends({
        getBoardPosition: () => board.getGame(),
        applyBoardReply,
    });

    board = new BoardPanel(backends[PANEL_NAMES.BOARD_PANEL_NAME], {
        onPositionChanged: () => { void maybePlayComputer(); },
    });

    panels = new PanelManager();
    const registered = panels.registerAll([
        new EnginePanel(backends[PANEL_NAMES.ENGINE_PANEL_NAME], {
            onEngineSideChanged: (side) => {
                computerSide = side;
                board.clearSelection();
                void maybePlayComputer();   // plays now if it is already the computer's turn
            },
        }),
        new EditorPanel(backends[PANEL_NAMES.EDITOR_PANEL_NAME], {
            onPositionPushed: async (position) => {
                const r = await api.newGame({ fen: buildFen(position.board, position.flags) });
                if (!r.ok) { board.showError(`New game: ${r.reason}`); return; }
                applyBoardReply(r);
                panels.close();
            },
        }),
        new ProfilePanel(backends[PANEL_NAMES.PROFILE_PANEL_NAME], {}),
        new SavesPanel(backends[PANEL_NAMES.SAVES_PANEL_NAME], {}),
    ]);
    if (!registered.ok) throw new Error(registered.reason);   // a startup bug: fail loudly

    // ----- the game's own handlers -----
    const gameHandlers: TypedHandlers<GameHandlerMap> = {
        undo: async () => {
            const turns = computerSide === null ? 1 : 2;   // also undo the computer's reply
            const r = await api.undoTurn({ turns: String(turns) });
            if (r.ok) applyBoardReply(r);
            else board.showError(`Undo: ${r.reason}`);
        },
    };

    // ----- merge every handler table into one entry point -----
    const created = App.create(board, panels, sendView, gameHandlers);
    if (!created.ok) throw new Error(created.reason);
    const app = created.app;

    // ----- window and backend pushes -----
    // main.ts calls setupWebSocket(), so it is not called here.
    initIpc(win, app);

    onBackendPush(ResponseType.UpdateBoard, (m) => {
        if (isUpdateBoard(m)) applyBoardReply(m);
    });

    return app;
}