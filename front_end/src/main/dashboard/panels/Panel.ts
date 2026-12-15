import  type { PanelName } from "./common/PanelConstants.ts";
import  type { Viewable } from "../../common/Interfaces/View.ts";

import type { PanelSuccess, PanelResponse } from "./common/PanelResponse.ts";
import { isPanelSuccess } from "./common/PanelResponse.ts";
import  type { TypedHandlers, Handler } from "../../common/Handler.ts";

export type PanelHandler = Handler;

export const PanelResponseCode = {
    PANEL_ERROR: 'error',
    PANEL_INFO: 'info',
    PANEL_LOADING: 'loading',
} as const;

export const STALE_REASON = 'stale';   // reply belongs to an earlier open of the panel
export const BUSY_REASON = 'busy';     // rejected because a request is already in flight

// T is the extra data that only exists on success
export interface PanelDisplayMessage {
    type: typeof PanelResponseCode[keyof typeof PanelResponseCode];
    text: string;
}

// "Nothing to show" is an empty message, never null, so the view type stays PanelDisplayMessage.
export const NO_MESSAGE: PanelDisplayMessage =
    { type: PanelResponseCode.PANEL_INFO, text: '' };
const LOADING_MESSAGE: PanelDisplayMessage =
    { type: PanelResponseCode.PANEL_LOADING, text: 'Loading...' };

export interface PanelHooks {
    onActionFailed?(action: string, reason: string): void;
}

export interface PanelBackend {}

export abstract class Panel<
    H extends PanelHooks = PanelHooks,
    B extends PanelBackend = PanelBackend,
    M extends Object = Object
> implements Viewable {
    abstract onOpen(): void;
    abstract onClose(): void;
    abstract getView(): object;

    protected readonly hooks: H;
    protected readonly backend: B;

    /** Fields every view has. Subclasses spread this into their own view. */
    protected baseView<T extends PanelName = PanelName>(): {
        type: T;
        message: PanelDisplayMessage;
    } {
        return { type: this.type as T, message: this.currentMessage };
    }

    abstract readonly handlers: TypedHandlers<M>;
    abstract readonly type: PanelName;
    constructor(hooks: H, backend: B) {
        this.hooks = hooks;
        this.backend = backend;
    }

    private revision = 0;
    //ask whether view changed. 

    private opToken = 0;
    //ask whehter in flight async still wanted. 

    private busyCount = 0;   // number of requests in flight (0 or 1 with the guard in call())
    private listeners = new Set<() => void>();
    private message: PanelDisplayMessage = NO_MESSAGE;

    protected get isBusy(): boolean { return this.busyCount > 0; }

    get currentRevision(): number { return this.revision; }
    
    protected update(mutate?: () => void): void {
        mutate?.();
        this.revision++;
        for (const listener of this.listeners) {
            try { listener(); }
            catch (e) { console.error("UI listener failed:", e); }
        }
    }

    protected invalidateOps(): void {
        this.opToken++;
        this.busyCount = 0;   // a dropped stale call never reaches its own decrement
    }

    protected changeMessage(type: PanelDisplayMessage['type'], text: string): void {
        this.update(() => { this.message = { type, text }; });
    }

    protected clearMessage(): void {
        this.update(() => { this.message = NO_MESSAGE; });
    }

    // Busy wins over any stored message. Always a PanelDisplayMessage.
    protected get currentMessage(): PanelDisplayMessage {
        return this.isBusy ? LOADING_MESSAGE : this.message;
    }

    subscribeToUpdates(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    static isSuccessResponse<T extends object = Record<never, never>>(
        response: PanelResponse<T>,
    ): response is PanelSuccess & T {
        return isPanelSuccess(response);
    }

    /**
     * Stale or busy-rejected: 
     * callers should do nothing (no state change, no hook, no error).
    */
    protected static isIgnorable(r: PanelResponse<any>): boolean {
        return !r.ok && (r.reason === STALE_REASON || r.reason === BUSY_REASON);
    }

    /** True while a new request must be refused. Subclasses can add their own reasons. */
    protected canStartCall(): boolean {
        return this.busyCount === 0;
    }


    // Never throws. Only one request at a time per panel.
    protected async call<T extends object>(
        label: string,
        request: () => Promise<PanelResponse<T>>,
    ): Promise<PanelResponse<T>> {
        if (!this.canStartCall()) return { ok: false, reason: BUSY_REASON };   // reject before sending

        const token = this.opToken;
        this.update(() => { this.busyCount++; this.message = NO_MESSAGE; });

        let response: PanelResponse<T>;
        try {
            response = await request();
        } catch (e) {
            response = { ok: false, reason: e instanceof Error ? e.message : String(e) };
        }

        if (token !== this.opToken) return { ok: false, reason: STALE_REASON };

        const errorText: string | null = response.ok ? null : `${label}: ${response.reason}`;
        this.update(() => {
            this.busyCount--;
            if (errorText !== null) {
                this.message = { type: PanelResponseCode.PANEL_ERROR, text: errorText };
            }
        });
        return response;
    }

    protected emit(fn: (h: H) => void): void {
        try { fn(this.hooks); }
        catch (e) { this.changeMessage(PanelResponseCode.PANEL_ERROR, `Panel hook failed: ${e}`); }
    }
}