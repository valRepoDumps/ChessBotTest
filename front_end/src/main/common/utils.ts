import { dialog, BrowserWindow } from 'electron';
import { state } from '../state.ts';

// any arguments, any return value
export type AnyFn = (...args: any[]) => any;

/** "Is this string one of the allowed values?", and tells TypeScript so. */
export function isOneOf<T extends string>(allowed: readonly T[], value: string): value is T {
  return (allowed as readonly string[]).includes(value);
}

/** Opens a native file picker. Returns the chosen path, or null if cancelled. */
export async function pickFile(options: {
    title: string;
    filters?: Electron.FileFilter[];
}): Promise<string | null> {
    const win = state.win ?? BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win!, {
        title: options.title,
        properties: ['openFile'],
        filters: options.filters,
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
}

export const ENGINE_FILTERS: Electron.FileFilter[] = [
    { name: 'Chess engines', extensions: process.platform === 'win32' ? ['exe'] : ['*'] },
    { name: 'All files', extensions: ['*'] },
];

/** Opens a native folder picker. Returns the chosen folder, or null if cancelled. */
export async function pickFolder(options: { title: string }): Promise<string | null> {
    const win = state.win ?? BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win!, {
        title: options.title,
        properties: ['openDirectory'],
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
}