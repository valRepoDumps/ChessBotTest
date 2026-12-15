import { START_FEN, EMPTY_FEN, parseFen, buildFen, validateSetup, clonePosition } from "../../common/fenUtils.ts";
import  type { EditorPanelView } from "../../views/panel_views/EditorPanelView.ts";
import { Panel,  type PanelBackend,  type PanelHooks, PanelResponseCode } from "./Panel.ts";
import  type { PanelResponse } from "./common/PanelResponse.ts";
import  type { Piece, Square, Flags, Fen } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import {  type Position, EMPTY_POSITION } from "../../common/Objs/ChessObjs/Chessgame.ts";
import {PANEL_NAMES} from "./common/PanelConstants.ts"
import type { TypedHandlers } from "../../common/Handler.ts";

export const ERASE_TOOL = 'erase';
export const NO_TOOL = null;
export const NO_DRAFT = null;

export const EDIT_HINT =
    'Pick a piece, then click squares. Click an occupied square with the same piece to remove it.';

export type EditorTool = Piece | typeof ERASE_TOOL | typeof NO_TOOL;

export interface EditorPanelBackend extends PanelBackend {
    // PanelResponse<Position> is { ok: true, board, flags } on success.
    getCurrentGame(): Promise<PanelResponse<Position>>;
}

export interface EditorPanelHooks extends PanelHooks {
    onPositionPushed?(position: Position): void;   // the program applies it to the main game. hopefully. 
    onDraftChanged?(position: Position): void;
    onToolChanged?(tool: EditorTool): void;
}

export interface EditorHandlerMap {
    'editor-square-click': { square: Square };
    'editor-change-tool': { tool: EditorTool };
    'editor-flags': { flags: Partial<Flags> };
    'editor-clear': void;
    'editor-initial': void;
    'editor-apply-fen': { fen: Fen };
    'editor-reload': void;
    'editor-push': void;
}


export class EditorPanel extends Panel<EditorPanelHooks, EditorPanelBackend, EditorHandlerMap> {
    readonly type = PANEL_NAMES.EDITOR_PANEL_NAME;
    // The unapplied edits. The real game lives in the backend, and the draft is
    // copied from it on open. null = nothing loaded yet.
    private _draft: Position | typeof NO_DRAFT = NO_DRAFT;
    private _tool: EditorTool = NO_TOOL;

    constructor(backend: EditorPanelBackend, hooks: EditorPanelHooks = {}) {
        super(hooks, backend);
    }

    // ----- panel functions -----
    getView(): EditorPanelView {
        const position = clonePosition(this._draft ?? EMPTY_POSITION);
        return {
            ...this.baseView(),
            tool: this._tool,
            position,
            fenText: buildFen(position.board, position.flags),
            isLoaded: this._draft !== NO_DRAFT,
        };
    }

    onOpen(): void {
        this.invalidateOps();
        this.update(() => { this._draft = NO_DRAFT; this._tool = NO_TOOL; });   // drop edits from last time
        void this.loadDraftFromGame();
    }

    onClose(): void {
        this.invalidateOps();   // late replies are ignored. The draft is simply discarded on the next open.
    }

    // ----- loading -----
    private async loadDraftFromGame() {
        const r = await this.call('Loading position', () => this.backend.getCurrentGame());
        if (Panel.isIgnorable(r)) return;

        if (!Panel.isSuccessResponse(r)) {
            // call() already showed the error. The draft stays empty until a retry
            // ('editor-reload') or a FEN is typed in.
            this.emit(h => h.onActionFailed?.('load-position', r.reason));
            return;
        }

        const loaded = clonePosition({ board: r.board, flags: r.flags });   // drops the `ok` field
        this.update(() => { this._draft = loaded; });
        this.changeMessage(PanelResponseCode.PANEL_INFO, EDIT_HINT);   // after the call, which clears messages
    }

    // ----- editing -----
// ----- editing -----
    // The ONLY method that writes _draft. To change what "replacing the draft" does
    // (validation, undo history, hooks, messages), change it here.
    private replaceDraft(position: Position): void {
        if (this.isBusy) return;
        const next = clonePosition(position);
        this.update(() => { this._draft = next; });
        this.emit(h => h.onDraftChanged?.(clonePosition(next)));
    }
    
    // Computes a new position from the current draft, then replaces the draft with it.
    // `change` must return a NEW position and never mutate the one it is given.
    private editDraft(change: (draft: Position) => Position): void {
        if (this._draft === NO_DRAFT) return;
        this.replaceDraft(change(this._draft));
    }

    private loadFenText(fen: Fen): void {
        const position = parseFen(fen);   // parse first, so a bad FEN never touches the draft
        if (!position) {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, 'Invalid FEN');
            return;
        }
        this.replaceDraft(position);
    }

    private squareClicked(square: Square): void {
        const tool = this._tool;   // const, so the narrowing below survives inside the callback
        if (tool === NO_TOOL) return;
        //if not using editing tools, nothing happened. 

        this.editDraft((draft) => {
            const board = { ...draft.board };
            if (tool === ERASE_TOOL || board[square] === tool) delete board[square];
            else board[square] = tool;
            return { ...draft, board };
        });
    }

    private changeFlags(patch: Partial<Flags>): void {
        this.editDraft((draft) => ({ ...draft, flags: { ...draft.flags, ...patch } }));
    }

    private toggleTool(tool: EditorTool): void {
        this.update(() => { this._tool = this._tool === tool ? NO_TOOL : tool; });
        this.emit(h => h.onToolChanged?.(this._tool));
    }

    // ----- pushing the draft out -----
    // Validates, then hands a copy to the program. The program decides what happens next
    // (change the main game, close the panel). The draft stays so the user can keep editing.
    private pushDraft(): void {
        if (this._draft === NO_DRAFT || this.isBusy) return;

        const position = clonePosition(this._draft);
        const error = validateSetup(position.board, position.flags);
        if (error) {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, error);
            return;
        }
        this.emit(h => h.onPositionPushed?.(position));
    }

    // ----- handlers -----
    readonly handlers: TypedHandlers<EditorHandlerMap> = {
        'editor-square-click': ({ square }) => this.squareClicked(square),
        'editor-change-tool': ({ tool }) => this.toggleTool(tool),
        'editor-flags': ({ flags }) => this.changeFlags(flags),
        'editor-clear': () => this.loadFenText(EMPTY_FEN),
        'editor-initial': () => this.loadFenText(START_FEN),
        'editor-apply-fen': ({ fen }) => this.loadFenText(fen),
        'editor-reload': () => { void this.loadDraftFromGame(); },
        'editor-push': () => this.pushDraft(),
    };
}