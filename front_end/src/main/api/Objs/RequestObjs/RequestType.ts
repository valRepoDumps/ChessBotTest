/** Every message the backend accepts. Values are the exact wire strings. */
export const RequestType = {
    // engines
    ListEngines: 'list_engines',
    InstallEngine: 'install_engine',
    UseEngine: 'use_engine',
    ListEngineOptions: 'list_engine_options',
    SetEngineOption: 'set_engine_option',
    SetEnginePreset: 'set_engine_preset',
    
    // board
    GetValidMoves: 'get_valid_moves',
    RequestMove: 'move_request',                   // VERIFY wire name
    RequestComputerMove: 'request_computer_move',  // VERIFY wire name
    UndoTurn: 'undo_turn',                         // VERIFY wire name
    NewGame: 'new_game',                           // VERIFY wire name

    // saves
    ListSaves: 'list_saves',
    SaveGame: 'save_game',                         // VERIFY: handler not uploaded
    DeleteSave: 'delete_save',                     // VERIFY wire name
    LoadGame: 'load_game',                         // VERIFY wire name

    // players
    ListPlayers: 'list_players',
    CreatePlayer: 'create_player',                 // VERIFY wire name
    DeletePlayer: 'delete_player',                 // VERIFY wire name
    SetCurrentPlayer: 'set_player',        // VERIFY: your JS called it set_player
    GetOpponent: 'get_opponent',                   // VERIFY wire name
} as const;

/** Union of all wire strings: use `RequestType` as a type. */
export type RequestType = typeof RequestType[keyof typeof RequestType];

/** Lets `RequestType.ListEngines` work in type positions, like an enum member. */
export declare namespace RequestType {
    type ListEngines = typeof RequestType.ListEngines;
    type InstallEngine = typeof RequestType.InstallEngine;
    type UseEngine = typeof RequestType.UseEngine;
    type ListEngineOptions = typeof RequestType.ListEngineOptions;
    type SetEngineOption = typeof RequestType.SetEngineOption;
    type SetEnginePreset = typeof RequestType.SetEnginePreset;

    type GetValidMoves = typeof RequestType.GetValidMoves;
    type RequestMove = typeof RequestType.RequestMove;
    type RequestComputerMove = typeof RequestType.RequestComputerMove;
    type UndoTurn = typeof RequestType.UndoTurn;
    type NewGame = typeof RequestType.NewGame;

    type ListSaves = typeof RequestType.ListSaves;
    type SaveGame = typeof RequestType.SaveGame;
    type DeleteSave = typeof RequestType.DeleteSave;
    type LoadGame = typeof RequestType.LoadGame;

    type ListPlayers = typeof RequestType.ListPlayers;
    type CreatePlayer = typeof RequestType.CreatePlayer;
    type DeletePlayer = typeof RequestType.DeletePlayer;
    type SetCurrentPlayer = typeof RequestType.SetCurrentPlayer;
    type GetOpponent = typeof RequestType.GetOpponent;
}