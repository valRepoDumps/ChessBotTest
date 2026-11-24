import {PlayerObj} from './playerObj.js';

export const COLORS = { green: '#4caf50', red: '#e5484d', blue: '#3c7fd6' };
export const NO_PROMOTION = '';   // no promo is empty string, cause null will break backend.
export const GAME_OVER_TEXT = { draw: 'draw', w: 'white won', b: 'black won' };
export const TIME_OUT_MS = 30000;

//link is relative to html file. 
export const DEFAULT_PROFILE_IMG = "./assets/profile_pic_placeholder.png"

export const DEFAULT_BLACK_PLAYER = new PlayerObj("Black", 'Unknown', DEFAULT_PROFILE_IMG);
export const DEFAULT_WHITE_PLAYER = new PlayerObj("White", 'Unknown', DEFAULT_PROFILE_IMG);
