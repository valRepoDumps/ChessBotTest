import { COLORS } from "../ChessObjs/ChessConstants.ts"

export type EnginePath = string;

export interface PickedEngineFile { path: EnginePath; }

export interface EngineObj{
  name: string;
  author: string;
}

export const ENGINE_STATES = {
  NO_ENGINE: null,
  WHITE_SIDE: COLORS.White,
  BLACK_SIDE: COLORS.Black
}

export type EngineState = 
  typeof ENGINE_STATES[keyof typeof ENGINE_STATES];
