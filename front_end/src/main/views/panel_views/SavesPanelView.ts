// SavesPanelView.ts
import  type { PanelView } from "./PanelView.ts";
import  type { SaveObj } from "../../common/Objs/SaveObjs/SaveObjs.ts";
import { PANEL_NAMES } from "../../dashboard/panels/common/PanelConstants.ts";

export interface SavesPanelView extends PanelView {   // PanelView has `message`
    type: typeof PANEL_NAMES.SAVES_PANEL_NAME;
    saves: SaveObj[];
    saveName: string;   // text in the name box, owned by the panel. used for creating new save. 
}