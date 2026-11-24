import {Player} from "../../common/playerObj.js";
import { DEFAULT_BLACK_PLAYER, DEFAULT_WHITE_PLAYER } from "../../common/constants.js";
export function createPlayerViews(ctx){
    const {state, backend, push, runBusy} = ctx;

    const playerViews = {
        opponent: DEFAULT_BLACK_PLAYER,
        currPlayer: DEFAULT_WHITE_PLAYER
    }
}