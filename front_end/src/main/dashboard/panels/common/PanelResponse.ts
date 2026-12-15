/** What a panel operation returns. Owned by the panels, not by the wire protocol. */
export interface BasePanelMessage {
    ok: boolean
}

export interface PanelSuccess extends BasePanelMessage{
    readonly ok: true;
}

export interface PanelFailure extends BasePanelMessage{
    readonly ok: false;
    readonly reason: string;
}

/** T is the extra data that only exists on success. */
export type PanelResponse<T extends object = Record<never, never>> =
    | (PanelSuccess & T)
    | PanelFailure;

export const PANEL_OK: PanelSuccess = { ok: true };

export const panelFailure = (reason: string): PanelFailure => ({ ok: false, reason });

export const describePanelError = (e: unknown): string =>
    e instanceof Error ? e.message : String(e);

export function isPanelSuccess<T extends object>(r: PanelResponse<T>): r is PanelSuccess & T {
    return r.ok === true;
}

export function isPanelFailure<T extends object>(r: PanelResponse<T>): r is PanelFailure {
    return r.ok === false;
}