import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGame } from './dashboard/game/game.ts'
import { setupWebSocket } from './websocket.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));   // in CommonJS, delete this line
const preloadPath = path.join(__dirname, '../preload/preload.cjs');
const indexPath = path.join(__dirname, '../renderer/index.html');

function createWindow(): void {
    const win = new BrowserWindow({
        width: 760,
        height: 900,
        backgroundColor: '#1d1b19',
        webPreferences: {
            preload: preloadPath,
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    // The game needs the window, so it is created here, not at the top of the file.
    // createGame builds the board and panels and calls initIpc(win, app).
    createGame(win);

    win.setMenuBarVisibility(false);
    void win.loadFile(indexPath);
    win.webContents.openDevTools();   // remove when done debugging
}

const wss = setupWebSocket();
wss.on('error', (err) => console.error('WebSocket server error:', err));

void app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
    wss.close();
    app.quit();
});