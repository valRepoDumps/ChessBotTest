import { describe, it, expect, vi } from "vitest";
import { PanelManager } from "../PanelManager.ts";
import { Panel, type PanelHooks } from "../Panel.ts";
import { PANEL_NAMES, NO_PANEL, type PanelName } from "../common/PanelConstants.ts";

// ----- helpers -----
const { EDITOR_PANEL_NAME: EDITOR, ENGINE_PANEL_NAME: ENGINE, PROFILE_PANEL_NAME: PROFILE, SAVES_PANEL_NAME: SAVES } = PANEL_NAMES;

/** A panel whose open/close can be spied on and made to throw. */
class FakePanel extends Panel<PanelHooks, {}, any> {
    readonly type: PanelName;
    readonly handlers: any;
    readonly opened = vi.fn();
    readonly closed = vi.fn();
    throwOnOpen = false;
    throwOnClose = false;

    constructor(type: PanelName, handlers: Record<string, (...a: any[]) => unknown> = {}) {
        super({}, {});
        this.type = type;
        this.handlers = handlers;
    }
    onOpen(): void {
        this.opened();
        if (this.throwOnOpen) throw new Error('open boom');
    }
    onClose(): void {
        this.closed();
        if (this.throwOnClose) throw new Error('close boom');
    }
    getView() { return this.baseView(); }
    poke() { this.update(); }   // simulates the panel changing what it shows
}

function makeManager(...names: PanelName[]) {
    const manager = new PanelManager();
    const panels = names.map((n) => new FakePanel(n));
    expect(manager.registerAll(panels).ok).toBe(true);
    return { manager, panels };
}

const call = (manager: PanelManager, name: string, payload?: unknown) =>
    (manager.handlers as any)[name](payload);

// ----- registration -----
describe('PanelManager register', () => {
    it('registers panels and lists them in registration order', () => {
        const { manager } = makeManager(PROFILE, EDITOR, SAVES);
        expect(manager.panelNames).toEqual([PROFILE, EDITOR, SAVES]);
    });

    it('refuses reserved names', () => {
        const manager = new PanelManager();
        for (const name of [PANEL_NAMES.BOARD_PANEL_NAME, PANEL_NAMES.NO_PANEL_NAME]) {
            const r = manager.register(new FakePanel(name));
            expect(r.ok).toBe(false);
            expect((r as any).reason).toContain('reserved');
        }
        expect(manager.panelNames).toEqual([]);
    });

    it('refuses a panel name that is already registered', () => {
        const { manager } = makeManager(EDITOR);
        const r = manager.register(new FakePanel(EDITOR));

        expect(r.ok).toBe(false);
        expect((r as any).reason).toContain('already registered');
        expect(manager.panelNames).toEqual([EDITOR]);
    });

    it('refuses a handler name that is already taken and registers nothing', () => {
        const manager = new PanelManager();
        manager.register(new FakePanel(EDITOR, { 'shared': () => 1 }));

        const clash = new FakePanel(SAVES, { 'mine': () => 2, 'shared': () => 3 });
        const r = manager.register(clash);

        expect(r.ok).toBe(false);
        expect((r as any).reason).toContain('shared');
        expect(manager.panelNames).toEqual([EDITOR]);
        expect((manager.handlers as any)['mine']).toBeUndefined();   // no half-registered panel
    });

    it('refuses a handler that clashes with the manager\'s own handlers', () => {
        const manager = new PanelManager();
        const r = manager.register(new FakePanel(EDITOR, { 'open-panel': () => 1 }));
        expect(r.ok).toBe(false);
    });

    it('registerAll stops at the first failure and returns it', () => {
        const manager = new PanelManager();
        const r = manager.registerAll([
            new FakePanel(EDITOR),
            new FakePanel(EDITOR),   // duplicate
            new FakePanel(SAVES),    // never reached
        ]);

        expect(PanelManager.isFailure(r)).toBe(true);
        expect(manager.panelNames).toEqual([EDITOR]);
    });

    it('isFailure and isSuccess tell the two apart', () => {
        expect(PanelManager.isSuccess({ ok: true })).toBe(true);
        expect(PanelManager.isFailure({ ok: true })).toBe(false);
        expect(PanelManager.isFailure({ ok: false, reason: 'x' })).toBe(true);
        expect(PanelManager.isSuccess({ ok: false, reason: 'x' })).toBe(false);
    });
});

// ----- opening and closing -----
describe('PanelManager open / close / toggle', () => {
    it('starts with nothing open', () => {
        const { manager } = makeManager(EDITOR);
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
    });

    it('opens a panel and calls its onOpen', () => {
        const { manager, panels } = makeManager(EDITOR);
        const r = manager.open(EDITOR);

        expect(r.ok).toBe(true);
        expect(manager.currentPanelName).toBe(EDITOR);
        expect(panels[0].opened).toHaveBeenCalledTimes(1);
    });

    it('fails for an unknown panel', () => {
        const { manager } = makeManager(EDITOR);
        const r = manager.open(SAVES);
        expect(r.ok).toBe(false);
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
    });

    it('does nothing when the panel is already open', () => {
        const { manager, panels } = makeManager(EDITOR);
        manager.open(EDITOR);
        const r = manager.open(EDITOR);

        expect(r.ok).toBe(true);
        expect(panels[0].opened).toHaveBeenCalledTimes(1);
        expect(panels[0].closed).not.toHaveBeenCalled();
    });

    it('closes the current panel before opening another', () => {
        const { manager, panels } = makeManager(EDITOR, SAVES);
        manager.open(EDITOR);
        manager.open(SAVES);

        expect(panels[0].closed).toHaveBeenCalledTimes(1);
        expect(panels[1].opened).toHaveBeenCalledTimes(1);
        expect(manager.currentPanelName).toBe(SAVES);
    });

    it('rolls back when onOpen throws', () => {
        const { manager, panels } = makeManager(EDITOR);
        panels[0].throwOnOpen = true;

        const r = manager.open(EDITOR);

        expect(r.ok).toBe(false);
        expect((r as any).reason).toContain('open boom');
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
        expect(panels[0].closed).toHaveBeenCalledTimes(1);
    });

    it('fails and leaves the new panel closed when the old panel\'s onClose throws', () => {
        const { manager, panels } = makeManager(EDITOR, SAVES);
        manager.open(EDITOR);
        panels[0].throwOnClose = true;

        const r = manager.open(SAVES);

        expect(r.ok).toBe(false);
        expect((r as any).reason).toContain('close boom');
        expect(panels[1].opened).not.toHaveBeenCalled();
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);   // the old one is closed anyway
    });

    it('close() closes the open panel', () => {
        const { manager, panels } = makeManager(EDITOR);
        manager.open(EDITOR);
        const r = manager.close();

        expect(r.ok).toBe(true);
        expect(panels[0].closed).toHaveBeenCalledTimes(1);
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
    });

    it('close() succeeds and does nothing when nothing is open', () => {
        const { manager } = makeManager(EDITOR);
        expect(manager.close().ok).toBe(true);
    });

    it('close() still closes the panel when onClose throws, and returns the failure', () => {
        const { manager, panels } = makeManager(EDITOR);
        manager.open(EDITOR);
        panels[0].throwOnClose = true;

        const r = manager.close();

        expect(r.ok).toBe(false);
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
    });

    it('toggle opens a closed panel and closes an open one', () => {
        const { manager } = makeManager(EDITOR);
        manager.toggle(EDITOR);
        expect(manager.currentPanelName).toBe(EDITOR);
        manager.toggle(EDITOR);
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
    });
});

// ----- handlers -----
describe('PanelManager handlers', () => {
    it('exposes open-panel, close-panel and toggle-panel', () => {
        const { manager } = makeManager(EDITOR);

        call(manager, 'open-panel', EDITOR);
        expect(manager.currentPanelName).toBe(EDITOR);
        call(manager, 'close-panel');
        expect(manager.currentPanelName).toBe(PANEL_NAMES.NO_PANEL_NAME);
        call(manager, 'toggle-panel', EDITOR);
        expect(manager.currentPanelName).toBe(EDITOR);
    });

    it('refuses a panel handler while that panel is closed', async () => {
        const manager = new PanelManager();
        const fn = vi.fn();
        manager.register(new FakePanel(EDITOR, { 'do-it': fn }));

        const r = await call(manager, 'do-it');

        expect(r.ok).toBe(false);
        expect(r.reason).toContain('not open');
        expect(fn).not.toHaveBeenCalled();
    });

    it('refuses a handler of a panel that is not the open one', async () => {
        const manager = new PanelManager();
        const fn = vi.fn();
        manager.registerAll([new FakePanel(EDITOR), new FakePanel(SAVES, { 'do-it': fn })]);
        manager.open(EDITOR);

        const r = await call(manager, 'do-it');
        expect(r.ok).toBe(false);
        expect(fn).not.toHaveBeenCalled();
    });

    it('runs a handler of the open panel and wraps its result', async () => {
        const manager = new PanelManager();
        const fn = vi.fn((p: { n: number }) => p.n * 2);
        manager.register(new FakePanel(EDITOR, { 'double': fn }));
        manager.open(EDITOR);

        const r = await call(manager, 'double', { n: 21 });

        expect(fn).toHaveBeenCalledWith({ n: 21 });
        expect(r).toEqual({ ok: true, value: 42 });
    });

    it('awaits an async handler', async () => {
        const manager = new PanelManager();
        manager.register(new FakePanel(EDITOR, { 'later': async () => 'done' }));
        manager.open(EDITOR);

        expect(await call(manager, 'later')).toEqual({ ok: true, value: 'done' });
    });

    it('turns a throwing handler into a failure', async () => {
        const manager = new PanelManager();
        manager.register(new FakePanel(EDITOR, { 'bad': () => { throw new Error('boom'); } }));
        manager.open(EDITOR);

        const r = await call(manager, 'bad');

        expect(r.ok).toBe(false);
        expect(r.reason).toContain('bad');
        expect(r.reason).toContain('boom');
    });

    it('turns a rejecting async handler into a failure', async () => {
        const manager = new PanelManager();
        manager.register(new FakePanel(EDITOR, { 'bad': async () => { throw new Error('async boom'); } }));
        manager.open(EDITOR);

        const r = await call(manager, 'bad');
        expect(r.ok).toBe(false);
        expect(r.reason).toContain('async boom');
    });
});

// ----- view -----
describe('PanelManager getView', () => {
    it('shows NO_PANEL when nothing is open', () => {
        const { manager } = makeManager(EDITOR, SAVES);
        expect(manager.getView()).toEqual({ panelNames: [EDITOR, SAVES], panelView: NO_PANEL });
    });

    it('shows the open panel\'s view', () => {
        const { manager } = makeManager(EDITOR, SAVES);
        manager.open(SAVES);

        const view = manager.getView();
        expect(view.panelNames).toEqual([EDITOR, SAVES]);
        expect((view.panelView as any).type).toBe(SAVES);
    });

    it('goes back to NO_PANEL after close', () => {
        const { manager } = makeManager(EDITOR);
        manager.open(EDITOR);
        manager.close();
        expect(manager.getView().panelView).toBe(NO_PANEL);
    });
});

// ----- subscriptions -----
describe('PanelManager subscribe', () => {
    it('notifies on open and on close', () => {
        const { manager } = makeManager(EDITOR);
        const listener = vi.fn();
        manager.subscribe(listener);

        manager.open(EDITOR);
        const afterOpen = listener.mock.calls.length;
        expect(afterOpen).toBeGreaterThan(0);

        manager.close();
        expect(listener.mock.calls.length).toBeGreaterThan(afterOpen);
    });

    it('notifies when the open panel changes what it shows', () => {
        const { manager, panels } = makeManager(EDITOR);
        manager.open(EDITOR);
        const listener = vi.fn();
        manager.subscribe(listener);

        panels[0].poke();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('does not notify about a closed panel', () => {
        const { manager, panels } = makeManager(EDITOR);
        manager.open(EDITOR);
        manager.close();
        const listener = vi.fn();
        manager.subscribe(listener);

        panels[0].poke();
        expect(listener).not.toHaveBeenCalled();
    });

    it('stops forwarding the previous panel when another one is opened', () => {
        const { manager, panels } = makeManager(EDITOR, SAVES);
        manager.open(EDITOR);
        manager.open(SAVES);
        const listener = vi.fn();
        manager.subscribe(listener);

        panels[0].poke();
        expect(listener).not.toHaveBeenCalled();
        panels[1].poke();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('stops after unsubscribe', () => {
        const { manager } = makeManager(EDITOR);
        const listener = vi.fn();
        const unsubscribe = manager.subscribe(listener);
        unsubscribe();

        manager.open(EDITOR);
        expect(listener).not.toHaveBeenCalled();
    });

    it('keeps notifying other listeners when one throws', () => {
        const { manager } = makeManager(EDITOR);
        const good = vi.fn();
        manager.subscribe(() => { throw new Error('bad renderer'); });
        manager.subscribe(good);

        expect(() => manager.open(EDITOR)).not.toThrow();
        expect(good).toHaveBeenCalled();
    });

    it('notifies even when opening fails, because the old panel was closed', () => {
        const { manager, panels } = makeManager(EDITOR, SAVES);
        manager.open(EDITOR);
        panels[0].throwOnClose = true;
        const listener = vi.fn();
        manager.subscribe(listener);

        manager.open(SAVES);
        expect(listener).toHaveBeenCalled();
    });
});