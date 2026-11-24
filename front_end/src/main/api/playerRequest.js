
import { request, send } from '../state.js';
import { PlayerObj } from '../common/playerObj.js';

// list entries carry only what the backend sends: player_id + name
const lite = (p) => ({ id: p.player_id, name: p.name });
const readList = (r) => (Array.isArray(r.players) ? r.players.map(lite) : null);

/** list_players -> send('players', { ok, reason, players: [{id, name}] }) */
export async function listPlayers(type = 'list_players') {
  const r = await request(type, {});
  const players = r.ok === true ? readList(r) : null;
  const ok = players !== null;
  const reason = ok ? '' : (r.reason || 'no response');
  send('players', { ok, reason, players: players ?? [] });
  return { ok, reason };
}

/**
 * create_player / delete_player: the backend answers with the fresh list, which is forwarded
 * as 'players'. If it ever answers without a list, ask for one (same idea as savesRequest).
 */
export async function changePlayers(type, payload, { okNotice = '', failPrefix = '' } = {}) {
  const r = await request(type, payload);
  let ok = r.ok === true;
  let reason = ok ? '' : (r.reason || 'rejected');
  let players = ok ? readList(r) : null;

  if (ok && !players) {
    const l = await request('list_players', {});
    players = l.ok === true ? readList(l) : null;
    if (!players) { ok = false; reason = l.reason || 'no response'; }
  }

  if (ok) send('players', { ok: true, reason: '', players });
  if (okNotice || !ok) send('notice', ok ? okNotice : `${failPrefix}: ${reason}`);
  return { ok, reason };
}

/**
 * set_player: the backend answers with "player" (+ "image_path"), not a list.
 * -> send('current_player', { ok, reason, player: PlayerObj })
 * Failures only produce a notice, so the UI keeps showing the previous player.
 */
export async function setCurrentPlayer(type, payload, { okNotice = '', failPrefix = '' } = {}) {
  const r = await request(type, payload);
  const ok = r.ok === true && r.player != null;
  const reason = ok ? '' : (r.reason || 'rejected');

  if (ok) send('current_player', { ok, reason, player: PlayerObj.fromBackend(r.player, r.image_path) });
  if (okNotice || !ok) send('notice', ok ? okNotice : `${failPrefix}: ${reason}`);
  return { ok, reason };
}