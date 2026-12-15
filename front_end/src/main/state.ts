import crypto from 'node:crypto';
import type { BrowserWindow } from 'electron';
import type WebSocket from 'ws';

import { failure, encodeRequest } from './api/common/RequestUtils.ts';
import type { BaseResponse } from './api/common/RequestUtils.ts';
import { RequestType } from './api/Objs/RequestObjs/RequestType.ts';
import { ResponseType } from './api/Objs/ResponseObjs/ResponseType.ts';


const WS_OPEN = 1;   // WebSocket.OPEN, without importing the runtime class

interface PendingRequest {
    resolve: (reply: BaseResponse) => void;
    timer: NodeJS.Timeout;
}

export const state = {
    win: null as BrowserWindow | null,
    client: null as WebSocket | null,
    pending: new Map<string, PendingRequest>(),
    PORT: 8765,
    CONFIRM_TIMEOUT_MS: 60_000,
};

// ----- messages the backend sends on its own (not replies) -----
type PushHandler = (message: BaseResponse) => void;
const pushHandlers = new Map<ResponseType, PushHandler>();

export function onBackendPush(type: ResponseType, handler: PushHandler): void {
    pushHandlers.set(type, handler);
}

export function dispatchPush(message: BaseResponse): void {
    try { pushHandlers.get(message.type)?.(message); }
    catch (e) { console.error(`Push handler "${message.type}" failed:`, e); }   // must not kill the socket
}

// ----- connection changes (not a backend message, so not a push) -----
type ConnectionListener = (connected: boolean) => void;
const connectionListeners = new Set<ConnectionListener>();

export function onConnectionChange(listener: ConnectionListener): () => void {
    connectionListeners.add(listener);
    return () => connectionListeners.delete(listener);
}

export function notifyConnection(connected: boolean): void {
    for (const listener of connectionListeners) {
        try { listener(connected); } catch (e) { console.error('Connection listener failed:', e); }
    }
}

// ----- main process -> renderer -----
export function send(channel: string, payload: unknown): void {
    if (state.win && !state.win.isDestroyed()) state.win.webContents.send(channel, payload);
}

// ----- main process -> backend -----
/** Sends a request and waits for the reply with the same id. Never rejects. */
export function request(
    type: RequestType,
    payload: object = {},
    timeoutMs = state.CONFIRM_TIMEOUT_MS,
): Promise<BaseResponse> {
    const client = state.client;
    if (!client || client.readyState !== WS_OPEN) {
        return Promise.resolve(failure('No external application connected'));
    }

    const id = crypto.randomUUID();
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            state.pending.delete(id);
            resolve(failure(`Timed out after ${timeoutMs} ms`));
        }, timeoutMs);
        state.pending.set(id, { resolve, timer });
        client.send(encodeRequest(type, payload, id));   // the id is added here, and only here
    });
}

/** Fails every waiting request now, so callers don't wait out their timeouts after a disconnect. */
export function failAllPending(reason: string): void {
    for (const { resolve, timer } of state.pending.values()) {
        clearTimeout(timer);
        resolve(failure(reason));
    }
    state.pending.clear();
}