import { api } from "../../../api/api.ts";
import { isFailure } from "../../../api/common/RequestUtils.ts";
import type { UpdateBoardReply } from "../../../api/Objs/ResponseObjs/ResponseObjs.ts";
import type  { SuccessResponse, FailureResponse } from "../../../api/common/RequestUtils.ts";

import { type  PanelResponse, PANEL_OK, panelFailure } from "./PanelResponse.ts";
import { PANEL_NAMES } from "./PanelConstants.ts";
import type { PanelBackends, BackendOf } from "./PanelConstants.ts";

import { NO_PLAYER } from "../../../common/Objs/PlayerObjs/PlayerConstants.ts";
import type { PlayerId } from "../../../common/Objs/PlayerObjs/PlayerConstants.ts";
import type { Position } from "../../../common/Objs/ChessObjs/Chessgame.ts";
import { pickFile, ENGINE_FILTERS, pickFolder } from "../../../common/utils.ts";

import * as conv from "../../../common/converters.ts"

/** What the adapters need from the game. Lambdas, so the board can be created after them. */
export interface AdapterDeps {
    getBoardPosition(): Position;
    applyBoardReply(reply: UpdateBoardReply): void;   // a reply that changed the board
}

function mapReply<S extends SuccessResponse, U extends object>(
    reply: S | FailureResponse,
    convert: (success: S) => U,
): PanelResponse<U> {
    if (isFailure(reply)) return panelFailure(reply.reason);
    return { ok: true, ...convert(reply) };
}

export function createBackends(deps: AdapterDeps): PanelBackends {
    let currentPlayerId: PlayerId | typeof NO_PLAYER = NO_PLAYER;   // the list reply doesn't say who is current

    const listPlayers = async () =>
        mapReply(await api.listPlayers(), (r) => conv.fromApiPlayerList(r, currentPlayerId));

    const board: BackendOf<typeof PANEL_NAMES.BOARD_PANEL_NAME> = {
        getValidMoves: async (square) =>
            mapReply(await api.getValidMoves({ square: conv.toApiSquare(square) }), conv.fromApiValidMoves),
        requestMove: async (move) =>
            mapReply(await api.requestMove(conv.toApiMove(move)), conv.fromApiBoardUpdate),
    };

    const engine: BackendOf<typeof PANEL_NAMES.ENGINE_PANEL_NAME> = {
        listEngines: async () => mapReply(await api.listEngines(), conv.fromApiEngines),
        useEngine: async (e) => {
            const r = await api.useEngine(conv.toApiUseEngine(e));
            if (!isFailure(r)) deps.applyBoardReply(r);
            return mapReply(r, () => ({}));
        },
        listCurrentEngineOptions: async () =>
            mapReply(await api.listEngineOptions(conv.toApiEngineOptionsQuery()), conv.fromApiEngineOptions),

        async setEngineOptions(pending) {
            for (const [name, value] of [...pending]) {   // copy, so it can't change mid-loop
                const r = await api.setEngineOption(conv.toApiOption(name, value));
                if (isFailure(r)) return panelFailure(`${name}: ${r.reason}`);
            }
            return PANEL_OK;
        },
        setEngineSide: async () => PANEL_OK,   // the backend doesn't store it; the game does
        pickEngineFile: async () => {
            const path = await pickFolder({ title: 'Choose the engine\'s folder' });
            return { ok: true, picked: path === null ? null : { path } };
        },
        installEngine: async (path) =>
            mapReply(await api.installEngine(conv.toApiInstallEngine(path)), conv.fromApiEngines),
    };

    const editor:BackendOf<typeof PANEL_NAMES.EDITOR_PANEL_NAME> = {
        getCurrentGame: async () => ({ ok: true, ...deps.getBoardPosition() }),
    };

    const profile: BackendOf<typeof PANEL_NAMES.PROFILE_PANEL_NAME> = {
        listPlayers,
        deletePlayer: async (id) => {
            const r = await api.deletePlayer(conv.toApiPlayerId(id));
            return isFailure(r) ? panelFailure(r.reason) : listPlayers();
        },
        createPlayer: async (p) => {
            const r = await api.createPlayer(conv.toApiNewPlayer(p));
            return isFailure(r) ? panelFailure(r.reason) : listPlayers();
        },
        setCurrentPlayer: async (id) => {
            const r = await api.setCurrentPlayer(conv.toApiPlayerId(id));
            if (isFailure(r)) return panelFailure(r.reason);
            currentPlayerId = conv.fromApiCurrentPlayerId(r);
            return listPlayers();
        },
    };

    const saves: BackendOf<typeof PANEL_NAMES.SAVES_PANEL_NAME> = {
        listSaves: async () => mapReply(await api.listSaves(), conv.fromApiSaveList),
        saveGame: async (name) => mapReply(await api.saveGame(conv.toApiSaveName(name)), conv.fromApiSaveGame),
        deleteSave: async (id) => mapReply(await api.deleteSave(conv.toApiSaveId(id)), conv.fromApiSaveList),
        loadGame: async (id) => {
            const r = await api.loadGame(conv.toApiSaveId(id));
            if (!isFailure(r)) deps.applyBoardReply(r);   // loading replaces the board
            return mapReply(r, () => ({}));
        },
    };

    return {
        [PANEL_NAMES.BOARD_PANEL_NAME]: board,
        [PANEL_NAMES.ENGINE_PANEL_NAME]: engine,
        [PANEL_NAMES.EDITOR_PANEL_NAME]: editor,
        [PANEL_NAMES.PROFILE_PANEL_NAME]: profile,
        [PANEL_NAMES.SAVES_PANEL_NAME]: saves,
    };
}