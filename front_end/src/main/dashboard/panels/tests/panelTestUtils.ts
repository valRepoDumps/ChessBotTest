/** Lets every pending promise callback run. */
export const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A promise you resolve by hand, to control when a request "finishes". */
export function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
}