import type { AnyFn } from "./utils.ts"
export type Handler = Record<string, AnyFn>;

/** For a payload map M, every key needs a function taking exactly that payload. */
export type TypedHandlers<M extends object> = {
    readonly [K in keyof M]: (payload: M[K]) => unknown;
};