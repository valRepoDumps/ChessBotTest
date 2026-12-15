import type { PanelView } from "./PanelView.ts";
import type { Position } from "../../common/Objs/ChessObjs/Chessgame.ts";
import type { EditorTool } from "../../dashboard/panels/EditorPanel.ts";
import { PANEL_NAMES } from "../../dashboard/panels/common/PanelConstants.ts"

export interface EditorPanelView extends PanelView{
    type: typeof PANEL_NAMES.EDITOR_PANEL_NAME;
    tool: EditorTool;
    
    fenText: string;
    position: Position;
    isLoaded: boolean;
    //whether a draft exist. 
}
