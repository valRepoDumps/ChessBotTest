import  type { BoardPanelBackend } from "../GamePanel.ts";
import  type { EnginePanelBackend } from "../EnginePanel.ts";
import  type { EditorPanelBackend } from "../EditorPanel.ts";
import  type { ProfilePanelBackend } from "../ProfilePanel.ts";
import  type { SavesPanelBackend } from "../SavesPanel.ts";

export const PANEL_NAMES = {
    EDITOR_PANEL_NAME : 'editor',
    ENGINE_PANEL_NAME : 'vs-computer',
    PROFILE_PANEL_NAME : 'players',
    SAVES_PANEL_NAME : 'saves',
    BOARD_PANEL_NAME: "board",
    NO_PANEL_NAME : 'null'
} as const;

export type PanelName = typeof PANEL_NAMES[keyof typeof PANEL_NAMES];

export const RESERVED_PANEL_NAMES: PanelName[] = [PANEL_NAMES.NO_PANEL_NAME, PANEL_NAMES.BOARD_PANEL_NAME];
//panel name is reserved, cannot use in panel manager. 
export const NO_PANEL = null;

export interface PanelBackends {
    [PANEL_NAMES.BOARD_PANEL_NAME]: BoardPanelBackend;
    [PANEL_NAMES.ENGINE_PANEL_NAME]: EnginePanelBackend;
    [PANEL_NAMES.EDITOR_PANEL_NAME]: EditorPanelBackend;
    [PANEL_NAMES.PROFILE_PANEL_NAME]: ProfilePanelBackend;
    [PANEL_NAMES.SAVES_PANEL_NAME]: SavesPanelBackend;
}

/** One backend type by panel name: BackendOf<typeof PANEL_NAMES.SAVES_PANEL_NAME>. */
export type BackendOf<N extends keyof PanelBackends> = PanelBackends[N];