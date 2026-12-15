import { describe, it, expect, vi } from "vitest";
import { ProfilePanel, type ProfilePanelBackend } from "../ProfilePanel.ts";
import { PanelResponseCode } from "../Panel.ts";
import { NO_PLAYER } from "../../../common/Objs/PlayerObjs/PlayerConstants.ts";
import type { PlayerId } from "../../../common/Objs/PlayerObjs/PlayerConstants.ts";
import type { PlayerObj, NewPlayer } from "../../../common/Objs/PlayerObjs/PlayerObj.ts";
import { validateNewPlayer } from "../../../common/playerUtils.ts";
import { flush, deferred } from "./panelTestUtils.ts";


// The real validation rules and view mapping are not what is tested here.
vi.mock("../../../common/playerUtils.ts", () => ({
    playerToView: vi.fn((p: any, currentId: unknown) => ({ id: p.id, name: p.name, isCurrent: p.id === currentId })),
    validateNewPlayer: vi.fn(() => null),
}));

// ----- helpers -----
const makePlayer = (id: string, name = `player ${id}`) => ({ id, name }) as unknown as PlayerObj;
const idOf = (id: string) => id as unknown as PlayerId;
const makeNewPlayer = () => ({ name: 'Ann', elo: 1200, passwordHash: 'secret-hash' }) as unknown as NewPlayer;

const list = (players: PlayerObj[], current: unknown = NO_PLAYER) =>
    ({ ok: true as const, players, currentPlayerId: current }) as any;

function makeBackend(players: PlayerObj[] = [], current: unknown = NO_PLAYER) {
    return {
        listPlayers: vi.fn(async () => list(players, current)),
        setCurrentPlayer: vi.fn(async (_id: PlayerId) => list(players, current)),
        deletePlayer: vi.fn(async (_id: PlayerId) => list(players, current)),
        createPlayer: vi.fn(async (_p: NewPlayer) => list(players, current)),
    } satisfies ProfilePanelBackend;
}

function makeHooks() {
    return {
        onActionFailed: vi.fn(),
        onPlayersRefreshed: vi.fn(),
        onPlayerSwitched: vi.fn(),
        onPlayerCreated: vi.fn(),
        onPlayerDeleted: vi.fn(),
    };
}

async function openPanel(backend: ReturnType<typeof makeBackend>, hooks = makeHooks()) {
    const panel = new ProfilePanel(backend, hooks);
    panel.onOpen();
    await flush();
    return { panel, hooks };
}

const viewPlayers = (panel: ProfilePanel) => panel.getView().players as any[];

// ----- opening -----
describe('ProfilePanel open', () => {
    it('loads the players and marks the current one', async () => {
        const players = [makePlayer('1', 'Ann'), makePlayer('2', 'Bob')];
        const { panel, hooks } = await openPanel(makeBackend(players, '2'));

        expect(viewPlayers(panel)).toEqual([
            { id: '1', name: 'Ann', isCurrent: false },
            { id: '2', name: 'Bob', isCurrent: true },
        ]);
        expect(hooks.onPlayersRefreshed).toHaveBeenCalledWith(players);
    });

    it('shows no players and reports the failure when loading fails', async () => {
        const backend = makeBackend();
        backend.listPlayers.mockResolvedValueOnce({ ok: false, reason: 'db down' } as any);
        const { panel, hooks } = await openPanel(backend);

        expect(viewPlayers(panel)).toEqual([]);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('refresh-players', 'db down');
        expect(panel.getView().message.type).toBe(PanelResponseCode.PANEL_ERROR);
    });

    it('refreshes on the "refresh-players" handler', async () => {
        const backend = makeBackend([makePlayer('1')]);
        const { panel } = await openPanel(backend);

        panel.handlers['refresh-players']();
        await flush();
        expect(backend.listPlayers).toHaveBeenCalledTimes(2);
    });
});

// ----- switching -----
describe('ProfilePanel use-player', () => {
    it('switches player, applies the new list and fires onPlayerSwitched', async () => {
        const players = [makePlayer('1'), makePlayer('2')];
        const backend = makeBackend(players, '1');
        backend.setCurrentPlayer.mockResolvedValueOnce(list(players, '2'));
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['use-player']({ playerId: idOf('2') });
        await flush();

        expect(backend.setCurrentPlayer).toHaveBeenCalledWith('2');
        expect(viewPlayers(panel).find((p) => p.id === '2').isCurrent).toBe(true);
        expect(hooks.onPlayerSwitched).toHaveBeenCalledWith(players[1]);
    });

    it('does not fire onPlayerSwitched if the player is missing from the new list', async () => {
        const backend = makeBackend([makePlayer('1')]);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['use-player']({ playerId: idOf('ghost') });
        await flush();
        expect(hooks.onPlayerSwitched).not.toHaveBeenCalled();
    });

    it('keeps the list and reports the failure when the backend refuses', async () => {
        const backend = makeBackend([makePlayer('1')], '1');
        backend.setCurrentPlayer.mockResolvedValueOnce({ ok: false, reason: 'nope' } as any);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['use-player']({ playerId: idOf('1') });
        await flush();

        expect(viewPlayers(panel)).toHaveLength(1);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('use-player', 'nope');
        expect(hooks.onPlayerSwitched).not.toHaveBeenCalled();
    });
});

// ----- deleting -----
describe('ProfilePanel delete-player', () => {
    it('applies the new list and fires onPlayerDeleted', async () => {
        const backend = makeBackend([makePlayer('1'), makePlayer('2')]);
        backend.deletePlayer.mockResolvedValueOnce(list([makePlayer('2')]));
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['delete-player']({ playerId: idOf('1') });
        await flush();

        expect(backend.deletePlayer).toHaveBeenCalledWith('1');
        expect(viewPlayers(panel).map((p) => p.id)).toEqual(['2']);
        expect(hooks.onPlayerDeleted).toHaveBeenCalledWith('1');
    });

    it('keeps the list when the backend refuses', async () => {
        const backend = makeBackend([makePlayer('1')]);
        backend.deletePlayer.mockResolvedValueOnce({ ok: false, reason: 'in use' } as any);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['delete-player']({ playerId: idOf('1') });
        await flush();

        expect(viewPlayers(panel)).toHaveLength(1);
        expect(hooks.onActionFailed).toHaveBeenCalledWith('delete-player', 'in use');
        expect(hooks.onPlayerDeleted).not.toHaveBeenCalled();
    });
});

// ----- creating -----
describe('ProfilePanel create-player', () => {
    it('shows the validation error and never calls the backend', async () => {
        vi.mocked(validateNewPlayer).mockReturnValueOnce('Name too short');
        const backend = makeBackend();
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['create-player'](makeNewPlayer());
        await flush();

        expect(backend.createPlayer).not.toHaveBeenCalled();
        expect(panel.getView().message).toEqual({ type: PanelResponseCode.PANEL_ERROR, text: 'Name too short' });
        expect(hooks.onPlayerCreated).not.toHaveBeenCalled();
    });

    it('applies the new list and fires onPlayerCreated without the password hash', async () => {
        const backend = makeBackend();
        backend.createPlayer.mockResolvedValueOnce(list([makePlayer('9', 'Ann')]));
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['create-player'](makeNewPlayer());
        await flush();

        expect(backend.createPlayer).toHaveBeenCalledTimes(1);
        expect(viewPlayers(panel).map((p) => p.id)).toEqual(['9']);
        const published = hooks.onPlayerCreated.mock.calls[0][0];
        expect(published).toMatchObject({ name: 'Ann', elo: 1200 });
        expect(published).not.toHaveProperty('passwordHash');
    });

    it('reports a backend failure and does not fire onPlayerCreated', async () => {
        const backend = makeBackend();
        backend.createPlayer.mockResolvedValueOnce({ ok: false, reason: 'duplicate name' } as any);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['create-player'](makeNewPlayer());
        await flush();

        expect(hooks.onActionFailed).toHaveBeenCalledWith('create-player', 'duplicate name');
        expect(hooks.onPlayerCreated).not.toHaveBeenCalled();
    });
});

// ----- concurrency -----
describe('ProfilePanel concurrency', () => {
    it('ignores a second action while one is in flight, without reporting an error', async () => {
        const d = deferred<any>();
        const backend = makeBackend([makePlayer('1')]);
        backend.deletePlayer.mockReturnValueOnce(d.promise);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['delete-player']({ playerId: idOf('1') });
        panel.handlers['delete-player']({ playerId: idOf('1') });
        await flush();
        expect(backend.deletePlayer).toHaveBeenCalledTimes(1);

        d.resolve(list([]));
        await flush();
        expect(hooks.onActionFailed).not.toHaveBeenCalled();
    });

    it('drops a late reply after the panel was closed', async () => {
        const d = deferred<any>();
        const backend = makeBackend([makePlayer('1')]);
        backend.deletePlayer.mockReturnValueOnce(d.promise);
        const { panel, hooks } = await openPanel(backend);

        panel.handlers['delete-player']({ playerId: idOf('1') });
        panel.onClose();
        d.resolve(list([]));
        await flush();

        expect(viewPlayers(panel)).toHaveLength(1);
        expect(hooks.onPlayerDeleted).not.toHaveBeenCalled();
    });

    it('works with no hooks given', async () => {
        const panel = new ProfilePanel(makeBackend([makePlayer('1')]));
        panel.onOpen();
        await flush();
        expect(viewPlayers(panel)).toHaveLength(1);
    });
});