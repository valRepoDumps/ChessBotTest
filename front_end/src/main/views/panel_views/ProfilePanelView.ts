// ProfilePanelView.ts
import type { PanelView } from "./PanelView.ts";

import type  { PlayerView } from "../misc/PlayerView.ts";
import {PANEL_NAMES} from "../../dashboard/panels/common/PanelConstants.ts"

export interface ProfilePanelView extends PanelView {   // PanelView has `message`
    type: typeof PANEL_NAMES.PROFILE_PANEL_NAME;
    players: PlayerView[];
    //dont need curent player cause playerView already contain isCurrent. 
}