import type { BoardPanelView } from "./views/panel_views/BoardPanelView.ts";
import type { PanelManagerView } from "./views/panel_views/PanelManagerView.ts";
import  type { BoardHandlerMap } from "./dashboard/panels/GamePanel.ts";
import  type { PanelResponse } from "./dashboard/panels/common/PanelResponse.ts";

import type { EngineHandlerMap } from "./dashboard/panels/EnginePanel.ts";
import type { EditorHandlerMap } from "./dashboard/panels/EditorPanel.ts";
import type { ProfileHandlerMap } from "./dashboard/panels/ProfilePanel.ts";
import type { SavesHandlerMap } from "./dashboard/panels/SavesPanel.ts";
import type { PanelManagerHandlerMap } from "./dashboard/panels/PanelManager.ts";
import type { GameHandlerMap } from "./dashboard/game/game.ts";
import type { AppHandlerMap } from "./dashboard/app.ts";

export const UI_CHANNEL = 'ui';       // renderer -> main: intents
export const VIEW_CHANNEL = 'view';   // main -> renderer: views

/** Every intent the renderer can send, with its payload type. Inherits each owner's map. */
export interface IntentMap extends
    BoardHandlerMap, EngineHandlerMap, EditorHandlerMap, ProfileHandlerMap,
    SavesHandlerMap, PanelManagerHandlerMap, GameHandlerMap, AppHandlerMap {}

/** What actually crosses IPC. The payload is untrusted at run time. */
export interface Intent {
    name: string;
    payload?: unknown;
}

export interface AppView {
    connected: boolean;
    board: BoardPanelView;
    panels: PanelManagerView;
}

export type IntentResponse = PanelResponse<{ value?: unknown }>;

export interface ChessApi {
    ui<K extends keyof IntentMap>(name: K, payload?: IntentMap[K]): Promise<IntentResponse>;
    onView(listener: (view: AppView) => void): () => void;
}