import { COLORS } from "../ChessObjs/ChessConstants"
export class EngineObj {
  constructor(
    public readonly name: string,
    public readonly author: string = '',
  ) {}
}

export const ENGINE_STATES = {
  NO_ENGINE: null,
  WHITE_SIDE: COLORS.White,
  BLACK_SIDE: COLORS.Black
}

export type EngineState = 
  typeof ENGINE_STATES[keyof typeof ENGINE_STATES];