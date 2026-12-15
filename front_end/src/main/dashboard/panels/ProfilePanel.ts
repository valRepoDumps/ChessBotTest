import  type { PlayerObj, NewPlayer } from "../../common/Objs/PlayerObjs/PlayerObj.ts";
import  type { ProfilePanelView} from "../../views/panel_views/ProfilePanelView.ts";
import { Panel,  type PanelBackend, type PanelHooks, PanelResponseCode } from "./Panel.ts";
import {  type PlayerId, MIN_ELO, MAX_ELO, NO_PLAYER } from "../../common/Objs/PlayerObjs/PlayerConstants.ts";
import { playerToView, validateNewPlayer } from "../../common/playerUtils.ts";
import  type { PlayerListPayload } from "../../common/Objs/PlayerObjs/PlayerObj.ts";

import  type { PanelResponse } from "./common/PanelResponse.ts";
import { PANEL_NAMES } from "./common/PanelConstants.ts";
import  type { TypedHandlers } from "../../common/Handler.ts";
export type PlayerListResponse = PanelResponse<PlayerListPayload>;

export interface ProfilePanelBackend extends PanelBackend {
    listPlayers(): Promise<PlayerListResponse>;
    setCurrentPlayer(playerId: PlayerId): Promise<PlayerListResponse>;
    deletePlayer(playerId: PlayerId): Promise<PlayerListResponse>;
    createPlayer(newPlayer: NewPlayer): Promise<PlayerListResponse>;
}

export type ProfilePanelAction =
    | 'refresh-players' | 'use-player' | 'delete-player' | 'create-player';

export interface ProfilePanelHooks extends PanelHooks {
    onPlayersRefreshed?(players: readonly PlayerObj[]): void;
    onPlayerSwitched?(player: PlayerObj): void;   // the program updates the player shown beside the board
    onPlayerCreated?(newPlayer: Omit<NewPlayer, 'passwordHash'>): void;
    onPlayerDeleted?(playerId: PlayerId): void;
}

export interface ProfileHandlerMap {
    'refresh-players': void;
    'use-player': { playerId: PlayerId };
    'delete-player': { playerId: PlayerId };
    'create-player': NewPlayer;
}

export class ProfilePanel extends Panel<ProfilePanelHooks, ProfilePanelBackend, ProfileHandlerMap> {
    readonly type = PANEL_NAMES.PROFILE_PANEL_NAME;

    private _players: PlayerObj[] = [];
    private _currentPlayerId: PlayerId | null = NO_PLAYER;

    constructor(backend: ProfilePanelBackend, hooks: ProfilePanelHooks = {}) {
        super(hooks, backend);
    }

    // ----- panel functions -----
    getView(): ProfilePanelView {
        return {
            ...this.baseView(),
            players: this._players.map((p) => playerToView(p, this._currentPlayerId)),
        };
    }

    onOpen(): void {
        this.invalidateOps();
        this.clearMessage();
        void this.refreshPlayers();
    }

    onClose(): void {
        this.invalidateOps();
    }

    // ----- helpers -----
    private findPlayer(id: PlayerId | null): PlayerObj | null {
        if (id === NO_PLAYER) return null;
        return this._players.find((p) => p.id === id) ?? null;
    }

    // The ONLY place that writes _players and _currentPlayerId.
    private applyPlayerList(list: PlayerListPayload): void {
        this.update(() => {
            this._players = list.players;
            this._currentPlayerId = list.currentPlayerId;
        });
    }

    // ----- loading -----
    // Returns false if the call was ignored (stale or busy).
    private async refreshPlayers(): Promise<void> {
        const r = await this.call('Loading players', () => this.backend.listPlayers());
        if (Panel.isIgnorable(r)) return;

        if (!Panel.isSuccessResponse(r)) {
            this.applyPlayerList({ players: [], currentPlayerId: NO_PLAYER });
            this.emit(h => h.onActionFailed?.('refresh-players', r.reason));
            return;
        }

        this.applyPlayerList(r);
        this.emit(h => h.onPlayersRefreshed?.(r.players));
    }

    // ----- actions -----
    private async runListAction(
        label: string,
        action: ProfilePanelAction,
        request: () => Promise<PlayerListResponse>,
    ): Promise<PlayerListPayload | null> {
        const r = await this.call(label, request);
        if (Panel.isIgnorable(r)) return null;

        if (!Panel.isSuccessResponse(r)) {
            this.emit(h => h.onActionFailed?.(action, r.reason));
            return null;   // list unchanged: the backend refused
        }
        const list = { players: r.players, currentPlayerId: r.currentPlayerId };
        this.applyPlayerList(list);
        return list;
    }

    private async usePlayer(playerId: PlayerId): Promise<void> {
        const list = await this.runListAction('Switching player', 'use-player',
            () => this.backend.setCurrentPlayer(playerId));
        if (!list) return;

        const player = list.players.find((p) => p.id === playerId);
        if (player) this.emit(h => h.onPlayerSwitched?.(player));
    }

    private async deletePlayer(playerId: PlayerId): Promise<void> {
        const list = await this.runListAction('Deleting player', 'delete-player',
            () => this.backend.deletePlayer(playerId));
        if (list) this.emit(h => h.onPlayerDeleted?.(playerId));
    }

    private async createPlayer(newPlayer: NewPlayer): Promise<void> {
        const error = validateNewPlayer(newPlayer);
        if (error) {
            this.changeMessage(PanelResponseCode.PANEL_ERROR, error);
            return;
        }
        const list = await this.runListAction('Adding player', 'create-player',
            () => this.backend.createPlayer(newPlayer));
        if (!list) return;

        const { passwordHash, ...publicFields } = newPlayer;   // the hook never sees the password hash
        this.emit(h => h.onPlayerCreated?.(publicFields));
    }

    // ----- handlers -----
    readonly handlers: TypedHandlers<ProfileHandlerMap> = {
        'refresh-players': () => { void this.refreshPlayers(); },
        'use-player': ({ playerId }) => { void this.usePlayer(playerId); },
        'delete-player': ({ playerId }) => { void this.deletePlayer(playerId); },
        'create-player': (newPlayer) => { void this.createPlayer(newPlayer); },
    };
}