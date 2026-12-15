import { describe, it, expect, vi, afterEach } from "vitest";
import {
    Panel, BUSY_REASON, STALE_REASON, NO_MESSAGE, PanelResponseCode,
    type PanelHooks, type PanelDisplayMessage,
} from "../Panel.ts";
import type { PanelResponse } from "../common/PanelResponse.ts";
import { PANEL_NAMES } from "../common/PanelConstants.ts";

// ----- helpers -----
/** A promise you resolve by hand, to control when a request "finishes". */
function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
}

/** Exposes the protected parts of Panel so they can be tested directly. */
class TestPanel extends Panel<PanelHooks> {
    readonly type = PANEL_NAMES.SAVES_PANEL_NAME;
    readonly handlers = {} as any;
    onOpen(): void {}
    onClose(): void {}
    getView() { return this.baseView(); }

    run<T extends object>(label: string, request: () => Promise<PanelResponse<T>>) {
        return this.call(label, request);
    }
    invalidate() { this.invalidateOps(); }
    setMessage(type: PanelDisplayMessage['type'], text: string) { this.changeMessage(type, text); }
    clearMsg() { this.clearMessage(); }
    fire(fn: (h: PanelHooks) => void) { this.emit(fn); }
    get busy() { return this.isBusy; }
    mutate(fn?: () => void) { this.update(fn); }
    static ignorable(r: PanelResponse<any>) { return Panel.isIgnorable(r); }
}

const makePanel = (hooks: PanelHooks = {}) => new TestPanel(hooks, {});

afterEach(() => { vi.restoreAllMocks(); });

// ----- call() -----
describe('Panel.call', () => {
    it('returns the backend response on success', async () => {
        const panel = makePanel();
        const r = await panel.run('Doing', async () => ({ ok: true as const, value: 42 }));
        expect(r).toEqual({ ok: true, value: 42 });
    });

    it('is busy and shows the loading message while a request is in flight', async () => {
        const panel = makePanel();
        const d = deferred<PanelResponse>();

        const pending = panel.run('Doing', () => d.promise);
        expect(panel.busy).toBe(true);
        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_LOADING);

        d.resolve({ ok: true });
        await pending;
        expect(panel.busy).toBe(false);
        expect(panel.getView().message).toEqual(NO_MESSAGE);
    });

    it('rejects a second call while one is in flight, without sending it', async () => {
        const panel = makePanel();
        const d = deferred<PanelResponse>();
        const second = vi.fn(async () => ({ ok: true as const }));

        const first = panel.run('First', () => d.promise);
        const r = await panel.run('Second', second);

        expect(r).toEqual({ ok: false, reason: BUSY_REASON });
        expect(second).not.toHaveBeenCalled();

        d.resolve({ ok: true });
        await first;
    });

    it('accepts a new call once the previous one finished', async () => {
        const panel = makePanel();
        await panel.run('First', async () => ({ ok: true as const }));
        const r = await panel.run('Second', async () => ({ ok: true as const }));
        expect(r.ok).toBe(true);
    });

    it('shows "<label>: <reason>" as an error message when the backend fails', async () => {
        const panel = makePanel();
        const r = await panel.run('Loading saves', async () => ({ ok: false as const, reason: 'disk full' }));

        expect(r).toEqual({ ok: false, reason: 'disk full' });
        expect(panel.getView().message).toEqual({
            type: PanelResponseCode.PANEL_ERROR,
            text: 'Loading saves: disk full',
        });
        expect(panel.busy).toBe(false);
    });

    it('turns a thrown Error into a failure instead of throwing', async () => {
        const panel = makePanel();
        const r = await panel.run('Doing', async () => { throw new Error('boom'); });

        expect(r).toEqual({ ok: false, reason: 'boom' });
        expect(panel.getView().message.text).toBe('Doing: boom');
        expect(panel.busy).toBe(false);
    });

    it('turns a thrown non-Error into a failure with its string form', async () => {
        const panel = makePanel();
        const r = await panel.run('Doing', async () => { throw 'plain string'; });
        expect(r).toEqual({ ok: false, reason: 'plain string' });
    });

    it('clears the previous message when a new call starts', async () => {
        const panel = makePanel();
        panel.setMessage(PanelResponseCode.PANEL_ERROR, 'old error');

        const d = deferred<PanelResponse>();
        const pending = panel.run('Doing', () => d.promise);
        d.resolve({ ok: true });
        await pending;

        expect(panel.getView().message).toEqual(NO_MESSAGE);
    });
});

// ----- stale replies -----
describe('Panel.invalidateOps', () => {
    it('makes an in-flight call return STALE and show no error', async () => {
        const panel = makePanel();
        const d = deferred<PanelResponse>();

        const pending = panel.run('Doing', () => d.promise);
        panel.invalidate();                       // e.g. the panel was closed
        d.resolve({ ok: false, reason: 'late failure' });
        const r = await pending;

        expect(r).toEqual({ ok: false, reason: STALE_REASON });
        expect(panel.getView().message).toEqual(NO_MESSAGE);
    });

    it('resets busy so the panel can start a new call straight away', async () => {
        const panel = makePanel();
        const d = deferred<PanelResponse>();
        const stale = panel.run('Old', () => d.promise);

        panel.invalidate();
        expect(panel.busy).toBe(false);

        const r = await panel.run('New', async () => ({ ok: true as const }));
        expect(r.ok).toBe(true);

        d.resolve({ ok: true });
        await stale;
        expect(panel.busy).toBe(false);           // the stale call must not touch the counter
    });
});

// ----- isIgnorable / isSuccessResponse -----
describe('Panel static helpers', () => {
    it('isIgnorable is true only for stale and busy failures', () => {
        expect(TestPanel.ignorable({ ok: false, reason: STALE_REASON })).toBe(true);
        expect(TestPanel.ignorable({ ok: false, reason: BUSY_REASON })).toBe(true);
        expect(TestPanel.ignorable({ ok: false, reason: 'real error' })).toBe(false);
        expect(TestPanel.ignorable({ ok: true })).toBe(false);
    });

    it('isSuccessResponse tells success from failure', () => {
        expect(Panel.isSuccessResponse({ ok: true })).toBe(true);
        expect(Panel.isSuccessResponse({ ok: false, reason: 'x' })).toBe(false);
    });
});

// ----- updates and listeners -----
describe('Panel updates', () => {
    it('bumps the revision on every update', () => {
        const panel = makePanel();
        const before = panel.currentRevision;
        panel.mutate();
        panel.mutate();
        expect(panel.currentRevision).toBe(before + 2);
    });

    it('runs the mutation before notifying listeners', () => {
        const panel = makePanel();
        let value = 0;
        let seen = -1;
        panel.subscribeToUpdates(() => { seen = value; });

        panel.mutate(() => { value = 7; });
        expect(seen).toBe(7);
    });

    it('notifies subscribers, and stops after unsubscribe', () => {
        const panel = makePanel();
        const listener = vi.fn();
        const unsubscribe = panel.subscribeToUpdates(listener);

        panel.mutate();
        expect(listener).toHaveBeenCalledTimes(1);

        unsubscribe();
        panel.mutate();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('keeps notifying other listeners when one throws', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const panel = makePanel();
        const good = vi.fn();
        panel.subscribeToUpdates(() => { throw new Error('bad renderer'); });
        panel.subscribeToUpdates(good);

        expect(() => panel.mutate()).not.toThrow();
        expect(good).toHaveBeenCalledTimes(1);
    });
});

// ----- messages -----
describe('Panel messages', () => {
    it('changeMessage and clearMessage update the view', () => {
        const panel = makePanel();
        panel.setMessage(PanelResponseCode.PANEL_INFO, 'hello');
        expect(panel.getView().message).toEqual({ type: PanelResponseCode.PANEL_INFO, text: 'hello' });

        panel.clearMsg();
        expect(panel.getView().message).toEqual(NO_MESSAGE);
    });

    it('baseView includes the panel type', () => {
        expect(makePanel().getView().type).toBe(PANEL_NAMES.SAVES_PANEL_NAME);
    });
});

// ----- emit -----
describe('Panel.emit', () => {
    it('calls the hook with the panel hooks', () => {
        const onActionFailed = vi.fn();
        const panel = makePanel({ onActionFailed });
        panel.fire(h => h.onActionFailed?.('x', 'why'));
        expect(onActionFailed).toHaveBeenCalledWith('x', 'why');
    });

    it('shows an error message instead of throwing when a hook throws', () => {
        const panel = makePanel({ onActionFailed: () => { throw new Error('hook broke'); } });

        expect(() => panel.fire(h => h.onActionFailed?.('x', 'why'))).not.toThrow();
        const msg = panel.getView().message;
        expect(msg.type).toBe(PanelResponseCode.PANEL_ERROR);
        expect(msg.text).toContain('hook broke');
    });
});