// Players panel: the list of saved players (switch / delete), and the current player
// shown beside the board. Registered in game.js under the name 'players' (the id of its
// <section> in index.html), so panelManager opens/closes/toggles it like the other panels.
//
// Backend answers arrive through onPlayers (list) and onCurrentPlayer (set_player),
// routed from main the same way saves.onSaves is.

export function createProfilePanel(ctx) {
  const { backend, push, runBusy } = ctx;

  const P = {
    list: { ok: true, reason: '', players: [], loading: true },   // [{ id, name }]
    current: null,                                                 // PlayerObj | null
  };

  // ----- panel lifecycle (called by panelManager) -----
  function onOpen() {
    P.list = { ...P.list, loading: true };
    backend.listPlayers().catch(console.error);   // panelManager pushes right after this; the answer pushes again
  }

  // ----- backend -> panel -----
  function onPlayers({ ok, reason, players = [] }) {
    P.list = { ok, reason, players, loading: false };
    push();
  }

  function onCurrentPlayer({ player }) {
    P.current = player;
    push();
  }

  const view = () => ({
    players: {
      ok: P.list.ok,
      reason: P.list.reason,
      loading: P.list.loading,
      list: P.list.players,
      currentId: P.current?.id ?? null,
    },
    currentPlayer: P.current,
  });

  const handlers = {
    'toggle-players': () => ctx.togglePanel('players'),

    'refresh-players': () => {
      P.list = { ...P.list, loading: true };
      push();
      return backend.listPlayers();
    },

    'use-player': ({ player_id }) =>
      runBusy('Switching player…', () => backend.setCurrentPlayer({ player_id })),

    'delete-player': ({ player_id }) =>
      runBusy('Deleting player…', () => backend.deletePlayer({ player_id })),
    
    'create-player': ({name, elo, image_path, password_hash}) =>
      runBusy('Adding player...', () => 
        backend.createPlayer({name, elo, image_path, password_hash}))
  };

  return { onOpen, view, handlers, onPlayers, onCurrentPlayer };
}