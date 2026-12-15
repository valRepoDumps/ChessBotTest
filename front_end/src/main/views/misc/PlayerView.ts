import  type { PlayerObj } from "../../common/Objs/PlayerObjs/PlayerObj.ts";

export interface PlayerView extends PlayerObj {
    isCurrent: boolean;
}