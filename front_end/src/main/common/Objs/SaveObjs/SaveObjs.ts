export type SaveId = string;   // match whatever your backend uses

export interface SaveObj {
    id: SaveId;
    name: string;
}

export const DEFAULT_SAVE_NAME = 'Untitled';
export const EMPTY_SAVE_NAME = '';