import {  type PlayerId,  type PlayerImgPath, NO_PLAYER } from "./PlayerConstants.ts";

export interface PlayerObj {
    id: PlayerId;
    name: string;
    elo?: number;
    imagePath?: PlayerImgPath;
}

export const DEFAULT_PLAYER: PlayerObj = {
    id: "67676767",
    name: "default_player",
    elo: 1000,
    imagePath: null
}

/** What the user fills in to create a player. The backend assigns the id. */
export interface NewPlayer {
    name: string;
    elo: number;
    imagePath: PlayerImgPath;
    passwordHash: string;   // hash it before it reaches the panel; the panel never stores it
}

export interface PlayerListPayload {
    players: PlayerObj[];
    currentPlayerId: PlayerId | typeof NO_PLAYER;
}
