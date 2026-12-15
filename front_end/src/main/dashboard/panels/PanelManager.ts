import { Panel } from "./Panel.ts";
import {  type PanelName, PANEL_NAMES, RESERVED_PANEL_NAMES, NO_PANEL } from "./common/PanelConstants.ts";
import  type { Viewable } from "../../common/Interfaces/View.ts";
import { NO_PANEL_VIEW,  type PanelView } from "../../views/panel_views/PanelView.ts";
import  type { Handler } from "../../common/Handler.ts";
import type { AnyFn } from "../../common/utils.ts";
import  type { PanelManagerView } from "../../views/panel_views/PanelManagerView.ts";

import {  type PanelResponse,  type PanelFailure,  type PanelSuccess, PANEL_OK, describePanelError, isPanelFailure, isPanelSuccess, panelFailure } from "./common/PanelResponse.ts";
import  type { TypedHandlers } from "../../common/Handler.ts";
export type PanelManagerResponse<T extends object = Record<never, never>> = PanelResponse<T>;

export interface PanelManagerHandlerMap {
    'open-panel': PanelName;
    'close-panel': void;
    'toggle-panel': PanelName;
}


const OK = PANEL_OK;
const failure = panelFailure;           // keeps the many `failure(...)` calls below unchanged
const describeError = describePanelError;

export class PanelManager implements Viewable {
    private panels = new Map<PanelName, Panel>();
    private openName: PanelName = PANEL_NAMES.NO_PANEL_NAME;
    private unsubscribeFromOpenPanel: (() => void) | null = null;
    private listeners = new Set<() => void>();

    /**
     * Every handler the renderer can call: the manager's own (open/close/toggle)
     * plus all registered panels' handlers. Each returns a PanelManagerResponse.
     * The main GameState merges this table into its own handlers.
     */
    private readonly ownHandlers: TypedHandlers<PanelManagerHandlerMap> = {
        'open-panel': (name) => this.open(name),
        'close-panel': () => this.close(),
        'toggle-panel': (name) => this.toggle(name),
    };
    readonly handlers: Handler = {...this.ownHandlers};
    // ----- checking responses -----
    /** True if the response is a failure. Afterwards `r.reason` is available. */
    static isFailure<T extends object>(r: PanelManagerResponse<T>): r is PanelFailure {
        return isPanelFailure(r);
    }

    /** True if the response is a success. Afterwards any payload fields are available. */
    static isSuccess<T extends object>(r: PanelManagerResponse<T>): r is PanelSuccess & T {
        return isPanelSuccess(r);
    }

    // ----- registration -----
    /** Adds a panel under its own `type`. Fails, and registers nothing, on any name clash. */
    register(panel: Panel<any, any, any>): PanelManagerResponse {
        const name = panel.type;
        if (RESERVED_PANEL_NAMES.includes(name)) return failure(`Panel name "${name}" is reserved`);
        if (this.panels.has(name)) return failure(`Panel "${name}" is already registered`);

        const existing = Object.keys(this.handlers);
        for (const handlerName of Object.keys(panel.handlers)) {
            if (existing.includes(handlerName)) {
                return failure(`Handler "${handlerName}" of "${name}" is already taken`);
            }
        }

        // All checks passed, so write. A failed register never leaves half a panel behind.
        for (const [handlerName, fn] of Object.entries(panel.handlers)) {
            this.handlers[handlerName] = this.guarded(panel, handlerName, fn as AnyFn);
        }
        this.panels.set(name, panel);
        return OK;
    }

    /** Registers panels in order. Stops at the first failure and returns it. */
    registerAll(panels: readonly Panel<any, any, any>[]): PanelManagerResponse {
        for (const panel of panels) {
            const r = this.register(panel);
            if (PanelManager.isFailure(r)) return r;
        }
        return OK;
    }

    /** Wraps a panel handler: refuses if the panel is closed, turns throws into failures. */
    private guarded(panel: Panel<any, any, any>, handlerName: string, fn: AnyFn): AnyFn {
        return async (payload?: unknown): Promise<PanelManagerResponse<{ value: unknown }>> => {
            if (this.openName !== panel.type) return failure(`Panel "${panel.type}" is not open`);
            try {
                return { ok: true, value: await fn(payload) };
            } catch (e) {
                return failure(`Handler "${handlerName}" failed: ${describeError(e)}`);
            }
        };
    }

    get panelNames(): PanelName[] {
        return [...this.panels.keys()];   // a Map keeps insertion order
    }


    // ----- opening and closing -----
    get currentPanelName(): PanelName { return this.openName; }

    /** Opens a panel, closing the current one first. */
    open(name: PanelName): PanelManagerResponse {
        const panel = this.panels.get(name);
        if (!panel) return failure(`Unknown panel "${name}"`);
        if (name === this.openName) return OK;

        const closed = this.closeCurrent();
        if (PanelManager.isFailure(closed)) {
            this.notify();   // the old panel is closed even though its onClose failed
            return closed;
        }

        this.openName = name;
        this.unsubscribeFromOpenPanel = panel.subscribeToUpdates(() => this.notify());
        try {
            panel.onOpen();
        } catch (e) {
            this.closeCurrent();   // roll back, so nothing is left half open
            this.notify();
            return failure(`Opening "${name}" failed: ${describeError(e)}`);
        }
        this.notify();
        return OK;
    }

    /** Closes the open panel. Succeeds and does nothing if none is open. */
    close(): PanelManagerResponse {
        if (this.openName === PANEL_NAMES.NO_PANEL_NAME) return OK;
        const r = this.closeCurrent();
        this.notify();
        return r;
    }

    /** Opens the panel, or closes it if it is already the open one. */
    toggle(name: PanelName): PanelManagerResponse {
        return name === this.openName ? this.close() : this.open(name);
    }

    // Updates state first and calls onClose after, so the manager stays consistent if onClose throws.
    private closeCurrent(): PanelManagerResponse {
        const name = this.openName;
        const panel = this.panels.get(name);
        if (!panel) return OK;

        this.unsubscribeFromOpenPanel?.();   // a closed panel can't trigger renders
        this.unsubscribeFromOpenPanel = null;
        this.openName = PANEL_NAMES.NO_PANEL_NAME;

        try {
            panel.onClose();
        } catch (e) {
            return failure(`Closing "${name}" failed: ${describeError(e)}`);
        }
        return OK;
    }

    // ----- view -----
    /** The open panel's view, or NO_PANEL when nothing is open. */
    getView(): PanelManagerView {
        return {
            panelNames: [...this.panels.keys()],   // registration order
            panelView: (this.panels.get(this.openName)?.getView() as PanelView | undefined) ?? NO_PANEL,
        };
    }

    /** Fires after every change to what is open or what the open panel shows. */
    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private notify(): void {
        for (const listener of this.listeners) {
            try { listener(); }
            catch { /* a broken renderer must not stop the other listeners */ }
        }
    }
}