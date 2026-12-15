import {  type PlayerObj,  type NewPlayer } from "./Objs/PlayerObjs/PlayerObj.ts";
import {  type PlayerId, MIN_ELO, MAX_ELO } from "./Objs/PlayerObjs/PlayerConstants.ts";
import  type { PlayerView } from "../views/misc/PlayerView.ts";

export function playerToView(player: PlayerObj, currentId: PlayerId | null): PlayerView {
    return { ...player, isCurrent: player.id === currentId };
}

/** Returns an error text, or null if the new player is acceptable. */
export function validateNewPlayer(p: NewPlayer): string | null {
    if (p.name.trim() === '') return 'Name cannot be empty';
    if (!Number.isInteger(p.elo) || p.elo < MIN_ELO || p.elo > MAX_ELO) {
        return `Elo must be a whole number from ${MIN_ELO} to ${MAX_ELO}`;
    }
    if (p.passwordHash === '') return 'Password cannot be empty';
    return null;
}
