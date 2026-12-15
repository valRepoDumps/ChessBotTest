import { type PanelDisplayMessage, NO_MESSAGE } from "../../dashboard/panels/Panel.ts";
import type { PanelName } from "../../dashboard/panels/common/PanelConstants.ts"

export interface PanelView {
    type: PanelName,
    message: PanelDisplayMessage | typeof NO_MESSAGE
}

export const NO_PANEL_VIEW = null;