import { AnyFn } from "../../common/utils";
import { EDITOR_PANEL_NAME } from "./EditorPanel";
import { PROFILE_PANEL_NAME } from "./ProfilePanel";
import { SAVES_PANEL_NAME } from "./SavesPanel";
import { ENGINE_PANEL_NAME } from "./EnginePanel";

export const NO_PANEL_NAME = 'null';

export interface Panel{
    onOpen: ()=> void;
    onClose: (ifRestore: boolean)=> void;
    view: () => object;
    handlers: PanelHandler;
    currentRevision: Number;
    //curent revision, same number mean hasnt changed compared to last time 
}

export type PanelHandler = Record<string, AnyFn>;

export type PanelName = typeof EDITOR_PANEL_NAME | 
                        typeof PROFILE_PANEL_NAME |
                        typeof SAVES_PANEL_NAME |
                        typeof ENGINE_PANEL_NAME |
                        typeof NO_PANEL_NAME;

