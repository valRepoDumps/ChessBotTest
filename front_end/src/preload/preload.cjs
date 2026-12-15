// src/preload/preload.ts
var import_electron = require("electron");

// src/main/IpcTypes.ts
var UI_CHANNEL = "ui";
var VIEW_CHANNEL = "view";

// src/preload/preload.ts
var api = {
  ui: (name, payload) => import_electron.ipcRenderer.invoke(UI_CHANNEL, { name, payload }),
  onView: (listener) => {
    const wrapped = (_e, view) => listener(view);
    import_electron.ipcRenderer.on(VIEW_CHANNEL, wrapped);
    return () => import_electron.ipcRenderer.removeListener(VIEW_CHANNEL, wrapped);
  }
};
import_electron.contextBridge.exposeInMainWorld("chess", api);
