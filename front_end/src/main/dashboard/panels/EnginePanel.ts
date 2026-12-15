import type { EngineObj } from "../../common/Objs/EngineObjs/Engine.ts";
import type { EngineOptions, OptionName, OptionValue } from "../../common/Objs/EngineObjs/OptionObjs.ts";
import type { EnginePanelView } from "../../views/panel_views/EnginePanelView.ts";
import { Panel, type PanelBackend, type PanelHooks, PanelResponseCode } from "./Panel.ts";
import type { PanelResponse } from "./common/PanelResponse.ts";
import type { Color } from "../../common/Objs/ChessObjs/ChessConstants.ts";
import { engineToView } from "../../common/engineUtils.ts";
import { PANEL_NAMES } from "./common/PanelConstants.ts";
import type { PendingChange } from "../../common/Objs/EngineObjs/OptionObjs.ts";
import type { TypedHandlers } from "../../common/Handler.ts";
import type { EnginePath } from "../../common/Objs/EngineObjs/Engine.ts";
import type { PickedEngineFile } from "../../common/Objs/EngineObjs/Engine.ts";
import { describePanelError } from "./common/PanelResponse.ts";

export const NO_ENGINE = -1;
export const EMPTY_ENGINE_OPTIONS = null;
export const COMPUTER_OFF = null;

export type EnginePanelEngineSide = Color | typeof COMPUTER_OFF;
export type PendingOptions = ReadonlyMap<OptionName, OptionValue>;
export type MutablePendingOptions = Map<OptionName, OptionValue>;

export interface EnginePanelBackend extends PanelBackend {
    listEngines(): Promise<PanelResponse<{ engines: EngineObj[] }>>;
    useEngine(engine: EngineObj): Promise<PanelResponse>;
    listCurrentEngineOptions(engine: EngineObj): Promise<PanelResponse<{ engineOptions: EngineOptions }>>;
    setEngineOptions(pending: PendingOptions): Promise<PanelResponse>;
    setEngineSide(side: EnginePanelEngineSide): Promise<PanelResponse>;
    
    /** Opens a file picker. Cancelling is a success with `picked: null`, not an error. */
    pickEngineFile(): Promise<PanelResponse<{ picked: PickedEngineFile | null }>>;
    /** Installs the engine at `path` and returns the new engine list. */
    installEngine(path: EnginePath): Promise<PanelResponse<{ engines: EngineObj[] }>>;
}

export type EnginePanelAction =
    | 'refresh-engines' | 'select-engine' | 'set-engine-side'
    | 'refresh-options' | 'apply-options';

export interface EnginePanelHooks extends PanelHooks {
    onEnginesRefreshed?(engines: readonly EngineObj[]): void;
    onEngineSelected?(engineIdx: number, engine: EngineObj): void;
    onEngineSideChanged?(side: EnginePanelEngineSide): void;
    onOptionsRefreshed?(options: EngineOptions | null): void;
    onPendingOptionsChanged?(pending: PendingOptions): void;
    onAdvancedToggled?(isOpen: boolean): void;
    onOptionsApplied?(applied: PendingOptions): void;
}

export interface EngineHandlerMap {
    'set-engine-side': { on: boolean; side: Color };
    'refresh-engines': void;
    'use-engine': { index: number };
    'toggle-advanced': void;
    'change-pending-options': PendingChange[];
    'apply-engine-options': void;
    'pick-engine': void;
}

export class EnginePanel extends Panel<EnginePanelHooks, EnginePanelBackend, EngineHandlerMap> {
    readonly type = PANEL_NAMES.ENGINE_PANEL_NAME;
    private _allEngines: EngineObj[] = [];
    private _currentEngineIdx = NO_ENGINE;
    private _currentEngineSide: EnginePanelEngineSide = COMPUTER_OFF;
    private _currentEngineOptions: EngineOptions | typeof EMPTY_ENGINE_OPTIONS = EMPTY_ENGINE_OPTIONS;
    private _isAdvancedOpen = false;
    private _pendingOptions: MutablePendingOptions = new Map();

    constructor(backend: EnginePanelBackend, hooks: EnginePanelHooks = {}) {
        super(hooks, backend);   // base class stores both
    }

    // ----- panel functions -----
    getView(): EnginePanelView {
        return {
            ...this.baseView(),
            engineViews: this._allEngines.map((e, i) => engineToView(e, i === this._currentEngineIdx)),
            engineSide: this._currentEngineSide,
            options: this._currentEngineOptions,
            isOptionsVisible: this._currentEngineOptions !== EMPTY_ENGINE_OPTIONS,
            isAdvancedOptionsVisible: this._isAdvancedOpen,
            pendingOptions: Object.fromEntries(this._pendingOptions),
        };
    }

    onOpen(): void {
        this.invalidateOps();
        this.clearMessage();
        void this.loadInitialData();
    }

    onClose(): void {
        this.invalidateOps();
        this._pendingOptions = new Map();
    }

    // Loads the engine list, then the options of the current engine (if any).
    private async loadInitialData() {
        if (!(await this.refreshEngines())) return;   // stale or busy: stop the chain
        await this.refreshEngineOptions();
    }

    // ----- engines -----
    // Returns false if the call was ignored (stale or busy).
    private async refreshEngines(): Promise<boolean> {
        const r = await this.call('Loading engines', () => this.backend.listEngines());
        if (Panel.isIgnorable(r)) return false;

        const engines = Panel.isSuccessResponse(r) ? r.engines : [];
        this.update(() => {
            this._allEngines = engines;
            if (this._currentEngineIdx >= engines.length) this._currentEngineIdx = NO_ENGINE;
        });

        if (Panel.isSuccessResponse(r)) this.emit(h => h.onEnginesRefreshed?.(engines));
        else this.emit(h => h.onActionFailed?.('refresh-engines', r.reason));
        return true;
    }

    async selectEngine(newIdx: number) {
        const engine = this._allEngines[newIdx];
        if (!engine) return;

        const r = await this.call('Switching engine', () => this.backend.useEngine(engine));
        if (Panel.isIgnorable(r)) return;
        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.('select-engine', r.reason));
            return;
        }
        this.update(() => { this._currentEngineIdx = newIdx; });
        this.emit(h => h.onEngineSelected?.(newIdx, engine));
        await this.refreshEngineOptions();
    }

    private async setEngineSide(side: EnginePanelEngineSide) {
        if (side !== COMPUTER_OFF && this._currentEngineIdx === NO_ENGINE) {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, 'Select an engine first');
            return;
        }
        const r = await this.call('Setting computer side', () => this.backend.setEngineSide(side));
        if (Panel.isIgnorable(r)) return;
        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.('set-engine-side', r.reason));
            return;
        }
        this.update(() => { this._currentEngineSide = side; });
        this.emit(h => h.onEngineSideChanged?.(side));
    }

    // ----- options -----
    private async refreshEngineOptions() {
        const engine = this._allEngines[this._currentEngineIdx];
        if (!engine) {
            // No engine selected: don't leave a previous engine's options on screen.
            if (this._currentEngineOptions !== EMPTY_ENGINE_OPTIONS) {
                this.update(() => { this._currentEngineOptions = EMPTY_ENGINE_OPTIONS; });
            }
            return;
        }

        const r = await this.call('Loading options',
            () => this.backend.listCurrentEngineOptions(engine));
        if (Panel.isIgnorable(r)) return;

        const options = Panel.isSuccessResponse(r) ? r.engineOptions : EMPTY_ENGINE_OPTIONS;
        this.update(() => {
            this._pendingOptions = new Map();   // edits belonged to the old values
            this._currentEngineOptions = options;
        });
        this.emit(h => h.onOptionsRefreshed?.(options));
    }

    private async applyOptions() {
        if (this._pendingOptions.size === 0) {
            this.changeMessage(PanelResponseCode.PANEL_INFO, 'No option changed');
            return;
        }
        const snapshot: PendingOptions = new Map(this._pendingOptions);

        const r = await this.call('Applying options', () => this.backend.setEngineOptions(snapshot));
        if (Panel.isIgnorable(r)) return;

        await this.refreshEngineOptions();   // re-sync controls; also clears pending

        // After the refresh, because call() clears the message when it starts.
        if (Panel.isSuccessResponse(r)) {
            this.emit(h => h.onOptionsApplied?.(snapshot));
        } else {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, `Applying options: ${r.reason}`);
            this.emit(h => h.onActionFailed?.('apply-options', r.reason));
        }
    }

    private changePendingOptions(changes: readonly { optionName: OptionName; value: OptionValue }[]) {
        if (changes.length === 0) return;
        this.update(() => {
            for (const { optionName, value } of changes) this._pendingOptions.set(optionName, value);
        });
        this.emit(h => h.onPendingOptionsChanged?.(new Map(this._pendingOptions)));
    }

    //----- pick engines -----
        /** Asks the user for an engine file, then installs it. The dialog is not a backend call,
     *  so it runs outside call() and the panel does not show "Loading..." while it is open. */
    private async pickAndInstallEngine() {
        if (!this.canStartCall()) return;

        let picked: PickedEngineFile | null;
        try {
            const r = await this.backend.pickEngineFile();
            if (!Panel.isSuccessResponse(r)) {
                this.changeMessage(PanelResponseCode.PANEL_ERROR, `Choosing engine: ${r.reason}`);
                this.emit(h => h.onActionFailed?.('install-engine', r.reason));
                return;
            }
            picked = r.picked;
        } catch (e) {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, `Choosing engine: ${describePanelError(e)}`);
            return;
        }
        if (picked === null) return;   // cancelled: nothing to do, nothing to show

        await this.installEngine(picked.path);
    }

    private async installEngine(path: EnginePath) {
        const r = await this.call('Installing engine', () => this.backend.installEngine(path));
        if (Panel.isIgnorable(r)) return;
        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.('install-engine', r.reason));
            return;
        }
        this.update(() => {
            this._allEngines = r.engines;
            // The list may have been reordered, so the stored index could point at another engine.
            if (this._currentEngineIdx >= r.engines.length) this._currentEngineIdx = NO_ENGINE;
        });
        this.emit(h => h.onEnginesRefreshed?.(r.engines));
    }

    // ----- handlers -----
    readonly handlers: TypedHandlers<EngineHandlerMap> = {
        'set-engine-side': ({ on, side }) => { void this.setEngineSide(on ? side : COMPUTER_OFF); },
        'refresh-engines': () => { void this.loadInitialData(); },   // also re-syncs options
        'use-engine': ({ index }) => { void this.selectEngine(index); },
        'toggle-advanced': () => {
            this.update(() => { this._isAdvancedOpen = !this._isAdvancedOpen; });
            this.emit(h => h.onAdvancedToggled?.(this._isAdvancedOpen));
        },
        'change-pending-options': (changes) => this.changePendingOptions(changes),
        'apply-engine-options': () => { void this.applyOptions(); },
        'pick-engine': () => { void this.pickAndInstallEngine(); },
    };
}
