/** Every message the backend sends back. Values are the exact wire strings. */
export const ResponseType = {
    Failure: 'failure',
    UpdateBoard: 'update_board',
    ListEngines: 'list_engines_response',
    ListEngineOptions: 'list_engine_options_response',
    SetEngineOption: 'set_engine_option_response',
    SetEnginePreset: 'set_engine_preset_response',
    GetValidMoves: 'get_valid_moves_response',
    ListSaves: 'list_saves_response',
    ListPlayers: 'list_players_response',
    SetCurrentPlayer: 'set_current_player_response',
    ListOpponent: 'list_opponent_response',
    SaveGame: 'save_game_response',
} as const;

/** Union of all wire strings: use `ResponseType` as a type. */
export type ResponseType = typeof ResponseType[keyof typeof ResponseType];

/** Lets `ResponseType.Failure` work in type positions, like an enum member. */
export declare namespace ResponseType {
    type Failure = typeof ResponseType.Failure;
    type UpdateBoard = typeof ResponseType.UpdateBoard;
    type ListEngines = typeof ResponseType.ListEngines;
    type ListEngineOptions = typeof ResponseType.ListEngineOptions;
    type SetEngineOption = typeof ResponseType.SetEngineOption;
    type SetEnginePreset = typeof ResponseType.SetEnginePreset;
    type GetValidMoves = typeof ResponseType.GetValidMoves;
    type ListSaves = typeof ResponseType.ListSaves;
    type ListPlayers = typeof ResponseType.ListPlayers;
    type SetCurrentPlayer = typeof ResponseType.SetCurrentPlayer;
    type ListOpponent = typeof ResponseType.ListOpponent;
    type SaveGame = typeof ResponseType.SaveGame;
}