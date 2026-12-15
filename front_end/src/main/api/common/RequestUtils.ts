import { RequestType } from "../Objs/RequestObjs/RequestType.ts";
import { ResponseType } from "../Objs/ResponseObjs/ResponseType.ts";
import type { RequestParams } from "./RequestRegistry.ts";
import type { Reply } from "./RequestRegistry.ts";
import { REGISTRY } from "./RequestRegistry.ts";
import {request} from "../../state.ts"
export interface BaseRequest { readonly type: RequestType; }

export interface BaseResponse {
    readonly ok: boolean;
    readonly type: ResponseType;
}
export interface SuccessResponse extends BaseResponse { readonly ok: true; }
export interface FailureResponse extends BaseResponse {
    readonly ok: false;
    readonly type: ResponseType.Failure;
    readonly reason: string;
}

export const failure = (reason: string): FailureResponse =>
    ({ ok: false, type: ResponseType.Failure, reason });

/** A guard, because `ok: boolean` on BaseResponse doesn't narrow by itself. */
export const isFailure = (r: BaseResponse): r is FailureResponse => r.ok === false;

export const describeError = (e: unknown): string =>
    e instanceof Error ? e.message : String(e);

// ===== The envelope: `id` exists only on the wire =====
export function encodeRequest(type: RequestType, params: object, id: string): string {
    return JSON.stringify({ type, id, ...params });
}

export interface DecodedMessage {
    id: string | undefined;
    body: BaseResponse;          // the message without its id
}

/** The only place raw JSON is checked. Returns null for anything that isn't a reply-shaped object. */
export function decodeMessage(raw: string): DecodedMessage | null {
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return null; }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;

    const { id, ...body } = parsed as Record<string, unknown>;
    if (typeof body.ok !== 'boolean' || typeof body.type !== 'string') return null;
    return { id: typeof id === 'string' ? id : undefined, body: body as unknown as BaseResponse };
}

export async function sendRequest<K extends RequestType>(
    type: K,
    params: RequestParams<K> = {} as RequestParams<K>,
): Promise<Reply<K>> {
    const entry = REGISTRY[type];
    const r = await request(type, params);   // one shared timeout (state.CONFIRM_TIMEOUT_MS)

    if (isFailure(r)) return failure(r.reason || 'rejected');
    if (r.type !== entry.response) {
        return failure(`"${type}" got a "${r.type}" reply, expected "${entry.response}"`);
    }
    const missing = (entry.required as readonly PropertyKey[]).filter((field) => !(field in r));
    if (missing.length > 0) return failure(`Malformed "${type}" reply: missing ${missing.map(String).join(', ')}`);

    return r as unknown as Reply<K>;   // safe: type and required fields were just checked
}