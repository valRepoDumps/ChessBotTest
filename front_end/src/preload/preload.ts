import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import type { ChessApi, AppView, Intent } from '../main/IpcTypes.ts';
import { VIEW_CHANNEL, UI_CHANNEL } from '../main/IpcTypes.ts';
const api: ChessApi = {
    ui: (name, payload) => ipcRenderer.invoke(UI_CHANNEL, { name, payload }),
    onView: (listener) => {
        const wrapped = (_e: IpcRendererEvent, view: AppView) => listener(view);
        ipcRenderer.on(VIEW_CHANNEL, wrapped);
        return () => ipcRenderer.removeListener(VIEW_CHANNEL, wrapped);
    },
};

contextBridge.exposeInMainWorld('chess', api);