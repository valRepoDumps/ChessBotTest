import  type { PanelView } from "./PanelView.ts";

import { NO_PANEL_VIEW } from "./PanelView.ts";
import  type { PanelName } from "../../dashboard/panels/common/PanelConstants.ts";

export interface PanelManagerView {
    panelNames: PanelName[];                 // left: one button per name
    panelView: PanelView | typeof NO_PANEL_VIEW;  // right: the open panel's view
}