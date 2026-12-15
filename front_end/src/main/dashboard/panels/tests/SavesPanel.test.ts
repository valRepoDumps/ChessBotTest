import { describe, it, expect, vi, beforeEach } from "vitest";
import { SavesPanel, type SavesPanelBackend, type SavesPanelHooks } from "../SavesPanel.ts";
import { PanelResponseCode } from "../Panel.ts";
import { DEFAULT_SAVE_NAME, EMPTY_SAVE_NAME } from "../../../common/Objs/SaveObjs/SaveObjs.ts";
import { SaveId, SaveObj } from "../../../common/Objs/SaveObjs/SaveObjs.ts";

// ----- helpers -----
// Adjust the fields to match your real SaveObj. Only `id` is read by these tests.
const makeSave = (id: string, name = `save ${id}`): SaveObj =>
    ({ id, name, savedAt: '2026-12-15T09:00:00Z' }) as unknown as SaveObj;
const idOf = (id: string) => id as unknown as SaveId;

/** Lets every pending promise callback run. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
}

function makeBackend(initial: SaveObj[] = []) {
    return {
        listSaves: vi.fn(async () => ({ ok: true as const, saves: initial })),
        saveGame: vi.fn(async (name: string) => ({ ok: true as const, ...makeSave('new', name) })),
        deleteSave: vi.fn(async (_id: SaveId) => ({ ok: true as const, saves: [] as SaveObj[] })),
        loadGame: vi.fn(async (_id: SaveId) => ({ ok: true as const })),
    } satisfies SavesPanelBackend;
}

function makeHooks() {
    return {
        onActionFailed: vi.fn(),
        onSavesRefreshed: vi.fn(),
        onGameSaved: vi.fn(),
        onGameLoaded: vi.fn(),
        onSaveDeleted: vi.fn(),
    } satisfies SavesPanelHooks;
}

/** Opens the panel and waits for the initial list to load. */
async function openPanel(backend: ReturnType<typeof makeBackend>, hooks = makeHooks()) {
    const panel = new SavesPanel(backend, hooks);
    panel.onOpen();
    await flush();
    return { panel, hooks };
}

// ----- opening -----
describe('SavesPanel open', () => {
    it('loads the saves and shows them in the view', async () => {
        const saves = [makeSave('1'), makeSave('2')];
        const { panel, hooks } = await openPanel(makeBackend(saves));

        expect(panel.getView().saves).toEqual(saves);
        expect(hooks.onSavesRefreshed).toHaveBeenCalledWith(saves);
    });

    it('shows an empty list and reports the failure when loading fails', async () => {
        const backend = makeBackend();
        backend.listSaves.mockResolvedValueOnce({ ok: false, reason: 'no disk' } as any);
        const { panel, hooks } = await openPanel(backend);

        expect(panel.getView().saves).toEqual([]);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('refresh-saves', 'no disk');
        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_ERROR);
    });

    it('refreshes on the "refresh-saves" handler', async () => {
        const backend = makeBackend([makeSave('1')]);
        const { panel } = await openPanel(backend);

        panel.handlers['refresh-saves']();
        await flush();
        expect(backend.listSaves).toHaveBeenCalledTimes(2);
    });
});

// ----- view -----
describe('SavesPanel view', () => {
    it('returns a copy of the list, so the renderer cannot change the panel', async () => {
        const { panel } = await openPanel(makeBackend([makeSave('1')]));

        panel.getView().saves.push(makeSave('hacked'));
        expect(panel.getView().saves).toHaveLength(1);
    });

    it('starts with an empty name box', async () => {
        const { panel } = await openPanel(makeBackend());
        expect(panel.getView().saveName).toBe(EMPTY_SAVE_NAME);
    });

    it('updates the name box on "change-save-name"', async () => {
        const { panel } = await openPanel(makeBackend());
        panel.handlers['change-save-name']({ name: 'my game' });
        expect(panel.getView().saveName).toBe('my game');
    });
});

// ----- saving -----
describe('SavesPanel save', () => {
    let backend: ReturnType<typeof makeBackend>;
    beforeEach(() => { backend = makeBackend([makeSave('1')]); });

    it('sends the trimmed name, appends the new save and clears the box', async () => {
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['change-save-name']({ name: '  Game 2  ' });
        panel.handlers['save']();
        await flush();

        expect(backend.saveGame).toHaveBeenCalledWith('Game 2');
        const saves = panel.getView().saves;
        expect(saves).toHaveLength(2);
        expect(saves[1]).toMatchObject({ id: 'new', name: 'Game 2' });
        expect(panel.getView().saveName).toBe(EMPTY_SAVE_NAME);
        expect(hooks.onGameSaved).toHaveBeenCalledWith('Game 2');
    });

    it('uses the default name when the box is empty or only spaces', async () => {
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['change-save-name']({ name: '   ' });
        panel.handlers['save']();
        await flush();

        expect(backend.saveGame).toHaveBeenCalledWith(DEFAULT_SAVE_NAME);
        expect(hooks.onGameSaved).toHaveBeenCalledWith(DEFAULT_SAVE_NAME);
    });

    it('does not store the response flag `ok` inside the saved entry', async () => {
        // addSave() receives the whole response (PanelSuccess & SaveObj).
        // If this fails, strip it first: const { ok, ...save } = r;
        const { panel } = await openPanel(backend);

        panel.handlers['save']();
        await flush();

        const added = panel.getView().saves[1] as unknown as Record<string, unknown>;
        expect(added).not.toHaveProperty('ok');
    });

    it('keeps the list and the name box when the backend refuses', async () => {
        backend.saveGame.mockResolvedValueOnce({ ok: false, reason: 'name taken' } as any);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['change-save-name']({ name: 'dup' });
        panel.handlers['save']();
        await flush();

        expect(panel.getView().saves).toHaveLength(1);
        expect(panel.getView().saveName).toBe('dup');
        expect(hooks.onActionFailed).toHaveBeenCalledWith('save-game', 'name taken');
        expect(hooks.onGameSaved).not.toHaveBeenCalled();
    });

    it('ignores a second save while the first is in flight', async () => {
        const d = deferred<any>();
        backend.saveGame.mockReturnValueOnce(d.promise);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['save']();
        panel.handlers['save']();
        await flush();
        expect(backend.saveGame).toHaveBeenCalledTimes(1);

        d.resolve({ ok: true, ...makeSave('new') });
        await flush();
        expect(hooks.onGameSaved).toHaveBeenCalledTimes(1);
        expect(hooks.onActionFailed).not.toHaveBeenCalled();   // "busy" is not an error
    });

    it('drops a late save reply after the panel was closed', async () => {
        const d = deferred<any>();
        backend.saveGame.mockReturnValueOnce(d.promise);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['save']();
        panel.onClose();
        d.resolve({ ok: true, ...makeSave('late') });
        await flush();

        expect(panel.getView().saves).toHaveLength(1);
        expect(hooks.onGameSaved).not.toHaveBeenCalled();
    });
});

// ----- deleting -----
describe('SavesPanel delete', () => {
    it('replaces the list with the backend list and fires the hook', async () => {
        const backend = makeBackend([makeSave('1'), makeSave('2')]);
        backend.deleteSave.mockResolvedValueOnce({ ok: true, saves: [makeSave('2')] });
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['delete-save']({ saveId: idOf('1') });
        await flush();

        expect(backend.deleteSave).toHaveBeenCalledWith('1');
        expect(panel.getView().saves).toEqual([makeSave('2')]);
        expect(hooks.onSaveDeleted).toHaveBeenCalledWith('1');
    });

    it('keeps the list and reports the failure when the backend refuses', async () => {
        const backend = makeBackend([makeSave('1')]);
        backend.deleteSave.mockResolvedValueOnce({ ok: false, reason: 'locked' } as any);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['delete-save']({ saveId: idOf('1') });
        await flush();

        expect(panel.getView().saves).toHaveLength(1);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('delete-save', 'locked');
        expect(hooks.onSaveDeleted).not.toHaveBeenCalled();
    });
});

// ----- loading a game -----
describe('SavesPanel load', () => {
    it('calls the backend and fires onGameLoaded', async () => {
        const backend = makeBackend([makeSave('1')]);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['load']({ saveId: idOf('1') });
        await flush();

        expect(backend.loadGame).toHaveBeenCalledWith('1');
        expect(hooks.onGameLoaded).toHaveBeenCalledWith('1');
    });

    it('reports the failure and does not fire onGameLoaded', async () => {
        const backend = makeBackend([makeSave('1')]);
        backend.loadGame.mockResolvedValueOnce({ ok: false, reason: 'corrupt' } as any);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['load']({ saveId: idOf('1') });
        await flush();

        expect(hooks.onActionFailed).toHaveBeenCalledWith('load-game', 'corrupt');
        expect(hooks.onGameLoaded).not.toHaveBeenCalled();
    });
});

// ----- hooks -----
describe('SavesPanel hooks', () => {
    it('works with no hooks given', async () => {
        const panel = new SavesPanel(makeBackend([makeSave('1')]));
        panel.onOpen();
        await flush();
        panel.handlers['save']();
        await flush();
        expect(panel.getView().saves).toHaveLength(2);
    });

    it('shows an error message instead of crashing when a hook throws', async () => {
        const hooks = makeHooks();
        hooks.onGameSaved.mockImplementation(() => { throw new Error('hook broke'); });
        const { panel } = await openPanel(makeBackend(), hooks);

        panel.handlers['save']();
        await flush();

        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_ERROR);
        expect(panel.getView().message.text).toContain('hook broke');
    });
});