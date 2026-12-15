import {  type SaveId,  type SaveObj, DEFAULT_SAVE_NAME, EMPTY_SAVE_NAME } from "../../common/Objs/SaveObjs/SaveObjs.ts";
import  type { SavesPanelView } from "../../views/panel_views/SavesPanelView.ts";
import { Panel,  type PanelBackend, type PanelHooks } from "./Panel.ts";
import { PANEL_NAMES } from "./common/PanelConstants.ts";
import  type { PanelResponse } from "./common/PanelResponse.ts";
import  type { TypedHandlers } from "../../common/Handler.ts";
export interface SaveListPayload {
    saves: SaveObj[];
}

export type SaveListResponse = PanelResponse<SaveListPayload>;
export type SaveResponse = PanelResponse<SaveObj>;   // new

export interface SavesPanelBackend extends PanelBackend {
    listSaves(): Promise<SaveListResponse>;
    saveGame(name: string): Promise<SaveResponse>;
    deleteSave(saveId: SaveId): Promise<SaveListResponse>;
    loadGame(saveId: SaveId): Promise<PanelResponse>;
}

export type SavesPanelAction = 'refresh-saves' | 'save-game' | 'load-game' | 'delete-save';

export interface SavesPanelHooks extends PanelHooks {
    onSavesRefreshed?(saves: readonly SaveObj[]): void;
    onGameSaved?(name: string): void;
    onGameLoaded?(saveId: SaveId): void;   // the program refreshes the board and may start the computer
    onSaveDeleted?(saveId: SaveId): void;
}

export interface SavesHandlerMap {
    'refresh-saves': void;
    'change-save-name': { name: string };
    'save': void;
    'load': { saveId: SaveId };
    'delete-save': { saveId: SaveId };
}


export class SavesPanel extends Panel<SavesPanelHooks, SavesPanelBackend, SavesHandlerMap> {
    readonly type = PANEL_NAMES.SAVES_PANEL_NAME;
    private _saves: SaveObj[] = [];
    private _saveName = EMPTY_SAVE_NAME;   // unsaved text of the name box

    constructor(
        backend: SavesPanelBackend,
        hooks: SavesPanelHooks = {},
    ) {
        super(hooks, backend);
    }

    // ----- panel functions -----
    getView(): SavesPanelView {
        return {
            ...this.baseView(),
            saves: [...this._saves],   // copy, so the renderer can't mutate the list
            saveName: this._saveName,
        };
    }

    onOpen(): void {
        this.invalidateOps();
        this.clearMessage();
        void this.refreshSaves();

    }

    onClose(): void {
        this.invalidateOps();
    }

    // ----- applying results -----
    // The ONLY place that writes _saves.
    private applySaveList(list: SaveListPayload): void {
        this.update(() => { this._saves = list.saves; });
    }

    private addSave(save: SaveObj): void {
        this.applySaveList({saves: [...this._saves, save]});
    }

    // ----- loading -----
    private async refreshSaves(): Promise<void> {
        const r = await this.call('Loading saves', () => this.backend.listSaves());
        if (Panel.isIgnorable(r)) return;

        if (!Panel.isSuccessResponse(r)) {
            this.applySaveList({ saves: [] });
            this.emit(h => h.onActionFailed?.('refresh-saves', r.reason));
            return;
        }

        this.applySaveList(r);
        this.emit(h => h.onSavesRefreshed?.(r.saves));
    }

    // ----- actions -----
    // Runs a write that returns the new list. Returns true if it succeeded.
    private async runListAction(
        label: string,
        action: SavesPanelAction,
        request: () => Promise<SaveListResponse>,
    ): Promise<boolean> {
        const r = await this.call(label, request);

        if (Panel.isIgnorable(r)) return false;

        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.(action, r.reason));
            return false;   // list unchanged: the backend refused
        }
        this.applySaveList(r);
        return true;
    }

    private changeSaveName(name: string): void {
        this.update(() => { this._saveName = name; });
    }

    private async saveGame(): Promise<void> {
        const name = this._saveName.trim() || DEFAULT_SAVE_NAME;
        const r = await this.call('Saving game', () => this.backend.saveGame(name));

        if (Panel.isIgnorable(r)) return;

        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.('save-game', r.reason));
            return;
        }

        const { ok, ...save } = r;
        this.addSave(save as SaveObj);

        this.update(() => { this._saveName = EMPTY_SAVE_NAME; });   // clear the box only after success
        this.emit(h => h.onGameSaved?.(name));
    }

    private async deleteSave(saveId: SaveId): Promise<void> {
        if (await this.runListAction('Deleting save', 'delete-save', () => this.backend.deleteSave(saveId))) {
            this.emit(h => h.onSaveDeleted?.(saveId));
        }
    }

    private async loadGame(saveId: SaveId): Promise<void> {

        const r = await this.call('Loading game', () => this.backend.loadGame(saveId));
        if (Panel.isIgnorable(r)) return;

        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.('load-game', r.reason));
            return;
        }
        this.emit(h => h.onGameLoaded?.(saveId));
    }

    // ----- handlers -----
    readonly handlers: TypedHandlers<SavesHandlerMap> = {
        'refresh-saves': () => { void this.refreshSaves(); },
        'change-save-name': ({ name }) => this.changeSaveName(name),
        'save': () => { void this.saveGame(); },
        'load': ({ saveId }) => { void this.loadGame(saveId); },
        'delete-save': ({ saveId }) => { void this.deleteSave(saveId); },
    };
}