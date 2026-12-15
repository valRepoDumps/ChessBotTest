import { ipcMain } from 'electron';
import type { BrowserWindow } from 'electron';
import { UI_CHANNEL, VIEW_CHANNEL } from './IpcTypes.ts';
import type { AppView, Intent } from './IpcTypes.ts';
import { send, state, onConnectionChange } from './state.ts';
import type { App } from './dashboard/app.ts';

export const sendView = (view: AppView): void => send(VIEW_CHANNEL, view);

/** Connects the window to the app. Call once the window and the app exist. */
export function initIpc(win: BrowserWindow, app: App): void {
    state.win = win;

    ipcMain.removeHandler(UI_CHANNEL);   // a second window would otherwise throw
    ipcMain.handle(UI_CHANNEL, (_e, intent: Intent) => app.handle(intent));

    onConnectionChange((connected) => app.setConnected(connected));

    // The backend can connect before the window exists, so sync after the page loads.
    win.webContents.on('did-finish-load', () => {
        app.setConnected(state.client !== null);
        app.pushView();
    });
}