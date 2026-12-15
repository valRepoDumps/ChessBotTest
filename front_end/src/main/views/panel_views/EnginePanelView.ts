import type { EngineView } from "../misc/EngineView.ts";
import type { PanelView } from "./PanelView.ts";
import type { OptionName, OptionValue } from "../../common/Objs/EngineObjs/OptionObjs.ts";
import type { EnginePanelEngineSide } from "../../dashboard/panels/EnginePanel.ts";
import type { EngineOptions } from "../../common/Objs/EngineObjs/OptionObjs.ts";
import { PANEL_NAMES } from "../../dashboard/panels/common/PanelConstants.ts"
export interface EnginePanelView extends PanelView{
    type: typeof PANEL_NAMES.ENGINE_PANEL_NAME;
    isOptionsVisible: boolean;
    //whether options is visible.

    isAdvancedOptionsVisible: boolean;
    //whether advanced option is visible. 

    //currentPendingOptions = new Map();
    //pending unapplied engine options of option name -> value;
    //do not to sned this back, just send from front front end to backend.

    engineViews: EngineView[];

    engineSide: EnginePanelEngineSide;

    pendingOptions: Readonly<Record<OptionName, OptionValue>>;

    options: EngineOptions | null;
}

