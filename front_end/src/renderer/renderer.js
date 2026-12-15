// Thin view: draws the AppView pushed by main and forwards user intents.
// Load as a classic script (<script src="renderer.js"></script>), not type="module".

// ================= View objects (mirror the *View.ts files) =================
/**
 * @typedef {'w'|'b'} Color
 * @typedef {'error'|'info'|'loading'} MessageType
 * @typedef {{ type: MessageType, text: string }} PanelDisplayMessage   // text '' = nothing to show
 *
 * @typedef {{ turn: Color, K: boolean, Q: boolean, k: boolean, q: boolean,
 *             ep: string, half: number|string, full: number|string }} Flags
 * @typedef {{ board: Object<string,string>, flags: Flags }} Position   // board: 'e4' -> 'K' | 'p' ...
 * @typedef {Position & { isGameOver: boolean }} Chessgame
 *
 * @typedef {{ type: string, message: PanelDisplayMessage }} PanelView
 *
 * @typedef {PanelView & {
 *   type: 'board', game: Chessgame, selected: string|null,
 *   marks: Object<string,'selected'|'move'>,
 *   promotion: { from: string, to: string, color: Color, choices: string[] } | null }} BoardPanelView
 *
 * @typedef {PanelView & { type: 'editor', tool: string|null, fenText: string,
 *   position: Position, isLoaded: boolean }} EditorPanelView
 *
 * @typedef {{ name: string, type: 'check'|'spin'|'combo'|'button'|'string',
 *   value: string|null, current_value: string|null, min?: number, max?: number, vars?: string[] }} EngineOption
 * @typedef {{ label: string, supported: boolean, properties?: EngineOption[] }} PresetOption
 * @typedef {PanelView & { type: 'vs-computer',
 *   engineViews: { name: string, author: string, inUse: boolean }[],
 *   engineSide: Color|null,
 *   options: { presetOptions: PresetOption[], advancedOptions: EngineOption[] } | null,
 *   isOptionsVisible: boolean, isAdvancedOptionsVisible: boolean,
 *   pendingOptions: Object<string,string|undefined> }} EnginePanelView
 *
 * @typedef {{ id: string, name: string, elo: number, imagePath: string|null, isCurrent: boolean }} PlayerView
 * @typedef {PanelView & { type: 'players', players: PlayerView[] }} ProfilePanelView
 * @typedef {PanelView & { type: 'saves', saves: { id: string, name: string }[], saveName: string }} SavesPanelView
 *
 * @typedef {{ panelNames: string[], panelView: PanelView|null }} PanelManagerView   // panelView null = none open
 * @typedef {{ connected: boolean, board: BoardPanelView, panels: PanelManagerView }} AppView
 */

// ================= Constants =================
const FILES = 'abcdefgh';
const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const PIECES = [...'KQRBNPkqrbnp'];
const PANEL_IDS = ['editor', 'saves', 'vs-computer', 'players'];   // = the <section> ids in index.html
const PANEL_LABELS = { 'vs-computer': 'vs Computer', players: 'Players', saves: 'Saves', editor: 'New game' };
const MARK_COLORS = { selected: 'rgba(74,144,217,.55)', move: 'rgba(80,180,100,.55)' };
const MIN_ELO = 0, MAX_ELO = 3500, DEFAULT_ELO = 1200;
const PLACEHOLDER_PASSWORD_HASH = 'none';   // the panel rejects an empty hash; passwords don't exist yet

// ================= Helpers =================
const $ = (id) => document.getElementById(id);
const colorOf = (piece) => (piece === piece.toUpperCase() ? 'w' : 'b');
const glyph = (piece) => GLYPH[piece.toUpperCase()] + '\uFE0E';
const send = (name, payload) => window.chess.ui(name, payload);

// Never overwrite a field the user is typing in.
const setVal = (id, v) => {
  const node = $(id);
  if (node && document.activeElement !== node && node.value !== String(v)) node.value = v;
};
const setChecked = (id, v) => { const n = $(id); if (n && n.checked !== v) n.checked = v; };

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}
const note = (ul, text) => ul.append(el('li', { className: 'empty', textContent: text }));

// Rebuild a DOM section only when its data changed (keeps focus and avoids flicker).
const memoKeys = {};
function memo(name, data, build) {
  const key = JSON.stringify(data);
  if (memoKeys[name] === key) return;
  memoKeys[name] = key;
  build();
}

/** @type {AppView|null} */
let V = null;
let lastCurrentPlayer = null;   // only the open panel's view is sent, so remember the last known player

// ================= Rendering: board =================
function renderBoard(boardView, game, editing, busy) {
  const boardEl = $('board');
  boardEl.classList.toggle('busy', busy);
  const canDrag = !busy && !editing && !boardView.promotion;
  const squares = [];

  for (let r = 8; r >= 1; r--) {
    for (let f = 0; f < 8; f++) {
      const name = FILES[f] + r;
      const isSelected = !editing && boardView.selected === name;
      const sq = el('div', { className: `sq ${(f + r) % 2 ? 'dark' : 'light'}${isSelected ? ' selected' : ''}` });
      sq.dataset.sq = name;

      const mark = editing ? undefined : boardView.marks[name];
      if (mark) {
        const hl = el('div', { className: 'hl' });
        hl.style.background = MARK_COLORS[mark];
        sq.append(hl);
      }
      if (f === 0) sq.append(el('span', { className: 'coord rank', textContent: r }));
      if (r === 1) sq.append(el('span', { className: 'coord file', textContent: FILES[f] }));

      const piece = game.board[name];
      if (piece) {
        sq.append(el('div', { className: 'piece ' + colorOf(piece), textContent: glyph(piece), draggable: canDrag }));
      }
      squares.push(sq);
    }
  }
  boardEl.replaceChildren(...squares);
}

function renderPromotion(promotion) {
  document.querySelector('.promo-overlay')?.remove();
  if (!promotion) return;
  const overlay = el('div', { className: 'promo-overlay' });
  overlay.append(el('div', { className: 'promo-box' },
    ...promotion.choices.map((piece) =>
      el('button', {
        className: promotion.color,
        textContent: glyph(piece),
        onclick: () => send('board-promotion', { piece }),
      }))));
  overlay.onclick = (e) => { if (e.target === overlay) send('board-promotion', { piece: null }); };
  document.body.append(overlay);
}

// ================= Rendering: tabs =================
function renderTabs(names, activeType) {
  memo('tabs', [names, activeType], () => {
    $('panel-tabs').replaceChildren(...names.map((name) =>
      el('button', {
        className: name === activeType ? 'active' : '',
        textContent: PANEL_LABELS[name] ?? name,
        onclick: () => send('toggle-panel', name),   // clicking the open tab closes it
      })));
  });
}

// ================= Rendering: one function per panel =================
/** @param {EditorPanelView} v */
function renderEditor(v) {
  for (const b of $('palette').children) b.classList.toggle('active', b.dataset.tool === v.tool);
  setVal('e-fen', v.fenText);
  const f = v.position.flags;
  setVal('e-turn', f.turn);
  for (const c of ['K', 'Q', 'k', 'q']) setChecked('e-c' + c, f[c]);
  setVal('e-ep', f.ep);
  setVal('e-half', f.half);
  setVal('e-full', f.full);
}

/** @param {SavesPanelView} v */
function renderSaves(v) {
  setVal('save-name', v.saveName);
  memo('saves', v.saves, () => {
    const ul = $('save-list');
    ul.replaceChildren();
    if (!v.saves.length) return note(ul, 'No saved games yet. Name this game and save it.');
    for (const s of v.saves) {
      ul.append(el('li', {},
        el('div', {}, el('span', { textContent: s.name || s.id }), el('small', { textContent: s.id })),
        el('button', { textContent: 'Load', onclick: () => send('load', { saveId: s.id }) }),
        el('button', { textContent: 'Delete', onclick: () => send('delete-save', { saveId: s.id }) })));
    }
  });
}

// ----- engine options -----
// check -> checkbox, spin -> number within min/max, combo -> select, string -> text.
// `shown` = the user's unapplied value if there is one, else the engine's current value.
function makeInput(p, pendingValue) {
  const shown = pendingValue ?? p.current_value ?? p.value;
  if (p.type === 'check') {
    const input = el('input', { type: 'checkbox', checked: shown === 'true' });
    return { input, read: () => String(input.checked) };
  }
  let input;
  if (p.type === 'spin') {
    input = el('input', { type: 'number', value: shown ?? '' });
    if (p.min != null) input.min = p.min;
    if (p.max != null) input.max = p.max;
  } else if (p.type === 'combo') {
    input = el('select');
    for (const v of p.vars || []) input.add(new Option(v, v));
    input.value = shown ?? '';
  } else {
    input = el('input', { value: shown === '<empty>' ? '' : (shown ?? '') });
  }
  return { input, read: () => input.value };
}

const field = (p, input) => el('div', { className: 'row' }, el('label', {}, p.name, input));

// Putting a change into the pending map, then applying it, are two intents sent in order.
async function applyChanges(changes) {
  await send('change-pending-options', changes);
  await send('apply-engine-options');
}

function renderOption(p, pending) {
  if (p.type === 'button') {
    return el('div', { className: 'row' }, el('button', {
      textContent: p.name,
      onclick: () => applyChanges([{ optionName: p.name, value: undefined }]),
    }));
  }
  const { input, read } = makeInput(p, pending[p.name]);
  // 'change' fires on blur/enter, so typing doesn't trigger a re-render per keystroke.
  input.addEventListener('change', () =>
    send('change-pending-options', [{ optionName: p.name, value: read() }]));
  return field(p, input);
}

function renderPreset(preset, pending) {
  const reads = [];
  const box = el('div', {}, el('div', { className: 'section-title', textContent: preset.label }));
  for (const p of preset.properties ?? []) {
    const { input, read } = makeInput(p, pending[p.name]);
    reads.push({ name: p.name, read });
    box.append(field(p, input));
  }
  box.append(el('button', {
    textContent: 'Apply',
    onclick: () => applyChanges(reads.map(({ name, read }) => ({ optionName: name, value: read() }))),
  }));
  return box;
}

/** @param {EnginePanelView} v */
function renderEngine(v) {
  setChecked('vc-on', v.engineSide !== null);
  if (v.engineSide) setVal('vc-side', v.engineSide);
  $('vc-side').disabled = v.engineSide === null;

  memo('engines', v.engineViews, () => {
    const ul = $('engine-list');
    ul.replaceChildren();
    if (!v.engineViews.length) return note(ul, 'No engines found.');
    v.engineViews.forEach((e, i) => ul.append(el('li', {},
      el('div', {}, el('span', { textContent: e.name }), el('small', { textContent: e.author })),
      el('button', { textContent: e.inUse ? 'In use' : 'Use', disabled: e.inUse,
                     onclick: () => send('use-engine', { index: i }) }))));
  });

  const advanced = v.options?.advancedOptions ?? [];
  const presets = (v.options?.presetOptions ?? []).filter((p) => p.supported);
  $('engine-options').hidden = !v.isOptionsVisible;
  $('btn-advanced').hidden = !advanced.length;
  $('btn-advanced').textContent = v.isAdvancedOptionsVisible ? 'Hide advanced options' : 'Show advanced options';
  $('advanced-options').hidden = !v.isAdvancedOptionsVisible;

  // Rebuilt only when the options or the pending edits change.
  memo('options', [v.options, v.pendingOptions], () => {
    $('preset-options').replaceChildren(
      el('div', { className: 'section-title', textContent: 'Presets' }),
      ...(presets.length
        ? presets.map((p) => renderPreset(p, v.pendingOptions))
        : [el('div', { className: 'empty', textContent: 'No presets available for this engine.' })]));
    $('advanced-list').replaceChildren(...advanced.map((p) => renderOption(p, v.pendingOptions)));
  });
}

/** @param {ProfilePanelView} v */
function renderProfile(v) {
  const current = v.players.find((p) => p.isCurrent);
  if (current) lastCurrentPlayer = current;

  memo('players', v.players, () => {
    const ul = $('player-list');
    ul.replaceChildren();
    if (!v.players.length) return note(ul, 'No players found.');
    for (const p of v.players) {
      ul.append(el('li', {},
        el('div', {}, el('span', { textContent: p.name })),
        el('button', { textContent: p.isCurrent ? 'Current profile' : 'Switch profile', disabled: p.isCurrent,
                       onclick: () => send('use-player', { playerId: p.id }) }),
        el('button', { textContent: 'Delete', disabled: p.isCurrent,
                       onclick: () => send('delete-player', { playerId: p.id }) })));
    }
  });
}

function renderCurrentPlayer(p) {
  memo('current-player', p, () => {
    $('curr-player').replaceChildren(...(p ? [
      ...(p.imagePath ? [el('img', { className: 'avatar', src: p.imagePath, alt: '' })] : []),
      el('div', {}, el('span', { className: 'name', textContent: p.name }),
                    el('small', { textContent: `Elo ${p.elo}` })),
    ] : [el('span', { className: 'name', textContent: 'No player selected' })]));
  });
}

// Which render function belongs to which panel type.
const PANEL_RENDERERS = {
  editor: renderEditor,
  saves: renderSaves,
  'vs-computer': renderEngine,
  players: renderProfile,
};

// ================= Rendering: everything =================
/** @param {AppView} v */
function render(v) {
  V = v;
  const pv = v.panels.panelView;          // null when nothing is open
  const type = pv?.type ?? null;
  const editing = type === 'editor';

  const busy = v.board.message?.type === 'loading' || pv?.message?.type === 'loading';

  // While the editor is open, the middle board shows its draft instead of the game.
  renderBoard(v.board, editing ? pv.position : v.board.game, editing, busy);
  renderPromotion(v.board.promotion);

  // One message line: the open panel's message wins over the board's.
  $('msg').textContent = pv?.message?.text || v.board.message?.text || '';
  $('dot').classList.toggle('on', v.connected);
  $('conn').textContent = v.connected ? 'External application connected' : 'Waiting for external application';
  $('btn-undo').disabled = busy || editing;

  renderTabs(v.panels.panelNames, type);
  for (const id of PANEL_IDS) $(id).hidden = id !== type;
  document.body.classList.toggle('panel-open', type !== null);

  if (pv && PANEL_RENDERERS[type]) PANEL_RENDERERS[type](pv);
  renderCurrentPlayer(lastCurrentPlayer);
}

// ================= Player dialog =================
function openPlayerDialog() {
  if (document.querySelector('.dialog-overlay')) return;

  const name = el('input', { placeholder: 'Name', maxLength: 32 });
  const elo = el('input', { type: 'number', placeholder: 'Elo', min: MIN_ELO, max: MAX_ELO, value: DEFAULT_ELO });
  const err = el('small', { className: 'error' });
  const close = () => overlay.remove();

  const submit = () => {
    const n = name.value.trim();
    const e = Number(elo.value);
    if (!n) { err.textContent = 'Name is required'; return name.focus(); }
    if (!Number.isInteger(e) || e < MIN_ELO || e > MAX_ELO) {
      err.textContent = `Elo must be a whole number from ${MIN_ELO} to ${MAX_ELO}`;
      return elo.focus();
    }
    send('create-player', { name: n, elo: e, imagePath: null, passwordHash: PLACEHOLDER_PASSWORD_HASH });
    close();
  };

  const overlay = el('div', { className: 'dialog-overlay' },
    el('form', { className: 'dialog-box', onsubmit: (ev) => { ev.preventDefault(); submit(); } },
      el('h3', { textContent: 'New player' }),
      el('label', {}, 'Name', name),
      el('label', {}, 'Elo', elo),
      err,
      el('div', { className: 'row' },
        el('button', { type: 'button', textContent: 'Cancel', onclick: close }),
        el('button', { type: 'submit', textContent: 'Create' }))));
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  document.body.append(overlay);
  name.focus();
}

// ================= Input -> intents =================
const readFlags = () => ({
  turn: $('e-turn').value,
  K: $('e-cK').checked, Q: $('e-cQ').checked, k: $('e-ck').checked, q: $('e-cq').checked,
  ep: $('e-ep').value, half: $('e-half').value, full: $('e-full').value,
});

// palette (built once)
for (const piece of PIECES) {
  const b = el('button', { className: colorOf(piece), title: piece, textContent: glyph(piece) });
  b.dataset.tool = piece;
  $('palette').append(b);
}
const erase = el('button', { textContent: 'Erase' });
erase.dataset.tool = 'erase';
erase.style.cssText = 'width:auto;font-size:13px;padding:0 10px';
$('palette').append(erase);
$('palette').addEventListener('click', (e) => {
  const tool = e.target.closest('button')?.dataset.tool;
  if (tool) send('editor-change-tool', { tool });
});

const click = (id, fn) => $(id)?.addEventListener('click', fn);

click('btn-undo', () => send('undo'));
click('btn-new', () => send('open-panel', 'editor'));

// editor
click('btn-cancel', () => send('close-panel'));
click('btn-start', () => send('editor-push'));
click('btn-clear', () => send('editor-clear'));
click('btn-initial', () => send('editor-initial'));
click('btn-reload', () => send('editor-reload'));
click('btn-apply-fen', () => send('editor-apply-fen', { fen: $('e-fen').value }));
for (const id of ['e-turn', 'e-cK', 'e-cQ', 'e-ck', 'e-cq', 'e-ep', 'e-half', 'e-full']) {
  $(id).addEventListener('input', () => send('editor-flags', { flags: readFlags() }));
}

// saves
click('btn-refresh', () => send('refresh-saves'));
$('save-name').addEventListener('input', (e) => send('change-save-name', { name: e.target.value }));
click('btn-save', () => send('save'));

// vs computer
const sendComputer = () => send('set-engine-side', { on: $('vc-on').checked, side: $('vc-side').value });
$('vc-on').addEventListener('change', sendComputer);
$('vc-side').addEventListener('change', sendComputer);
click('btn-refresh-engines', () => send('refresh-engines'));
click('btn-advanced', () => send('toggle-advanced'));
click('btn-apply-advanced', () => send('apply-engine-options'));
click('btn-add-engine', () => send('pick-engine'));

// players
click('btn-refresh-players', () => send('refresh-players'));
click('btn-add-player', openPlayerDialog);

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (V?.board.promotion) send('board-promotion', { piece: null });
  document.querySelector('.dialog-overlay')?.remove();
});

// board (delegated)
const boardEl = $('board');
const editorOpen = () => V?.panels.panelView?.type === 'editor';
boardEl.addEventListener('click', (e) => {
  const sq = e.target.closest('.sq');
  if (sq) send('board-square', { square: sq.dataset.sq });   // the app routes it to the editor when open
});
boardEl.addEventListener('dragstart', (e) => {
  const sq = e.target.closest('.sq');
  if (!sq || !V || editorOpen() || V.board.promotion) return e.preventDefault();
  e.dataTransfer.setData('text/plain', sq.dataset.sq);
  send('board-drag-start');
});
boardEl.addEventListener('dragover', (e) => e.preventDefault());
boardEl.addEventListener('drop', (e) => {
  e.preventDefault();
  const sq = e.target.closest('.sq');
  const from = e.dataTransfer.getData('text/plain');
  if (sq && from) send('board-drop', { from, to: sq.dataset.sq });
});

// ================= Start =================
window.chess.onView(render);
send('ready');