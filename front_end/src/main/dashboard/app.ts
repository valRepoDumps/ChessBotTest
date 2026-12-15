import type { PanelResponse } from './panels/common/PanelResponse.ts';
import  type { AnyFn } from '../common/utils.ts';

import  type { PanelManager } from './panels/PanelManager.ts';
import  type { BoardPanel } from './panels/GamePanel.ts';
import { PANEL_NAMES } from './panels/common/PanelConstants.ts';
import type { Handler, TypedHandlers } from '../common/Handler.ts';
import type { Viewable } from '../common/Interfaces/View.ts';
import type { AppView, Intent, IntentResponse } from '../IpcTypes.ts';



import { panelFailure } from './panels/common/PanelResponse.ts';

export interface AppHandlerMap { ready: void; }

const describeError = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const isResponse = (x: unknown): x is PanelResponse =>
    typeof x === 'object' && x !== null && typeof (x as { ok?: unknown }).ok === 'boolean';

export class App implements Viewable {
    private connected = false;
    private pushQueued = false;

    private readonly board: BoardPanel;
    private readonly panels: PanelManager;
    private readonly handlers: Handler;
    private readonly sendView: (view: AppView) => void;

    private constructor(
        board: BoardPanel,
        panels: PanelManager,
        handlers: Handler,
        sendView: (view: AppView) => void,
    ) {
        this.board = board;
        this.panels = panels;
        this.handlers = handlers;
        this.sendView = sendView;
        this.board.subscribeToUpdates(() => this.schedulePush());
        this.panels.subscribe(() => this.schedulePush());
    }

    /** Builds the app. Fails, and builds nothing, if two handlers share a name. */
    static create(
        board: BoardPanel,
        panels: PanelManager,
        sendView: (view: AppView) => void,
        gameHandlers: Handler = {},
    ): PanelResponse<{ app: App }> {
        const appHandlers: TypedHandlers<AppHandlerMap> = { ready: () => app.pushView() };

        const handlers: Handler = {};
        const tables: [string, Handler][] = [
            ['board', App.boardHandlers(board, panels)],
            ['panels', panels.handlers],
            ['game', gameHandlers],
            ['app', appHandlers],
        ];
        for (const [owner, table] of tables) {
            for (const [name, fn] of Object.entries(table)) {
                if (name in handlers) return panelFailure(`Handler "${name}" of ${owner} is already taken`);
                handlers[name] = fn;
            }
        }
        const app: App = new App(board, panels, handlers, sendView);
        return { ok: true, app };
    }

    /** While the editor is open, square clicks edit the draft and dragging is ignored. */
    private static boardHandlers(board: BoardPanel, panels: PanelManager): Handler {
        const wrapped: Handler = {};
        for (const [name, fn] of Object.entries(board.handlers)) {
            wrapped[name] = async (payload?: unknown) => {
                if (panels.currentPanelName === PANEL_NAMES.EDITOR_PANEL_NAME) {
                    if (name === 'board-square') return panels.handlers['editor-square-click']?.(payload);
                    if (name === 'board-drag-start' || name === 'board-drop') return undefined;
                }
                return (fn as AnyFn)(payload);
            };
        }
        return wrapped;
    }

    getView(): AppView {
        return {
            connected: this.connected,
            board: this.board.getView(),
            panels: this.panels.getView(),
        };
    }

    pushView(): void {
        this.pushQueued = false;
        this.sendView(this.getView());
    }

    // Several updates in one tick become one push.
    private schedulePush(): void {
        if (this.pushQueued) return;
        this.pushQueued = true;
        queueMicrotask(() => this.pushView());
    }

    setConnected(connected: boolean): void {
        this.connected = connected;
        this.schedulePush();
    }

    /** The single entry point for the renderer. */
    async handle(intent: Intent): Promise<IntentResponse> {
        const fn = this.handlers[intent?.name];
        if (!fn) return panelFailure(`Unknown intent "${intent?.name}"`);
        try {
            const result = await fn(intent.payload);
            return isResponse(result) ? result : { ok: true, value: result };
        } catch (e) {
            return panelFailure(`Intent "${intent.name}" failed: ${describeError(e)}`);
        }
    }
}