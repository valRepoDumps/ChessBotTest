import { EngineObj } from "../../../Objects/EngineObj";
import { Panel } from "./Panel";

export const ENGINE_PANEL_NAME = 'vs-computer';

export interface EngineOptions {

    optionsOpen: boolean;
    //whether the setting panel is opened;

    advanceOptionsOpen: boolean;
    //whether the advanced setting panel is opened;

    options: {presets: [], advanced: []};

    pendingOptions: Map<string, unknown>;
    //option name -> new value. 
}

// export class EnginePanel extends Panel {
//     currentEngine: string;
//     currentPanel: EngineOptions;

//     engines: EngineObj[];


// }