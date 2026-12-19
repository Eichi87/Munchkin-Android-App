'use strict';
const VERSION = '0.2.0';
const STORE_KEY = 'munchkin.v1';

/* ---------- Spielregeln (Munchkin Grundspiel) ---------- */
const RACES = [
  { id: 'elf', name: 'Elf' },
  { id: 'dwarf', name: 'Zwerg' },
  { id: 'halfling', name: 'Halbling' },
];
const CLASSES = [
  { id: 'warrior', name: 'Krieger' },
  { id: 'wizard', name: 'Zauberer' },
  { id: 'thief', name: 'Dieb' },
  { id: 'cleric', name: 'Kleriker' },
];
const GENDERS = [
  { id: 'm', name: 'Männlich', icon: 'male' },
  { id: 'f', name: 'Weiblich', icon: 'female' },
];
const COLORS = ['#e8b04b', '#4fb3bf', '#d46a8c', '#8f7ad6', '#8fbf4f', '#d9824b'];
const maxLevel = () => (state.settings.epic ? 20 : 10);

/* ---------- Zustand (lokal gespeichert) ---------- */
const defaults = { settings: { wakeLock: true, epic: false }, players: [] };
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    return { settings: { ...defaults.settings, ...s.settings }, players: Array.isArray(s.players) ? s.players : [] };
  } catch { return structuredClone(defaults); }
}
const state = load();
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
const byId = id => state.players.find(p => p.id === id);
const power = p => p.level + p.gear;
const buzz = () => navigator.vibrate?.(8);

/* ---------- Kleine DOM-Helfer ---------- */
const $ = sel => document.querySelector(sel);
const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Ansicht ---------- */
const view = $('#view');
function render() {
  if (!state.players.length) {
    view.innerHTML = `
      <section class="empty">
        <button class="big-add" data-act="add" aria-label="Ersten Spieler hinzufügen">${icon('plus')}</button>
        <div>Spieler hinzufügen</div>
      </section>`;
    return;
  }
  const max = maxLevel();
  view.innerHTML = state.players.map(p => {
    const won = p.level >= max;
    const races = p.races.length ? p.races : ['human'];
    const traitIcons = [...races, ...p.classes].map(t => icon(t)).join('');
    const g = GENDERS.find(x => x.id === p.gender) || GENDERS[0];
    return `
    <article class="card${won ? ' winner' : ''}" data-id="${p.id}">
      <div class="card-head">
        <button class="who" data-act="edit" aria-label="${esc(p.name)} bearbeiten">
          <span class="dot" style="background:${p.color}"></span>
          <span class="name">${esc(p.name)}</span>
          ${won ? icon('crown', 'crown') : ''}
        </button>
        <span class="traits" data-act="edit">${traitIcons}</span>
        <button class="gender-btn" data-act="gender" aria-label="Geschlecht: ${g.name}, tippen zum Wechseln">${icon(g.icon)}</button>
      </div>
      <div class="card-body">
        <div class="stepper" aria-label="Level">
          <span class="lbl">${icon('level')}</span>
          <button class="step" data-act="level" data-d="-1" aria-label="Level runter">${icon('minus')}</button>
          <span class="val">${p.level}</span>
          <button class="step" data-act="level" data-d="1" aria-label="Level hoch">${icon('plus')}</button>
        </div>
        <div class="stepper" aria-label="Ausrüstung">
          <span class="lbl">${icon('gear')}</span>
          <button class="step" data-act="gear" data-d="-1" aria-label="Ausrüstung runter">${icon('minus')}</button>
          <span class="val small-val">${p.gear}</span>
          <button class="step" data-act="gear" data-d="1" aria-label="Ausrüstung hoch">${icon('plus')}</button>
        </div>
        <div class="power" aria-label="Kampfstärke ${power(p)}">${icon('power')}<span class="num">${power(p)}</span></div>
      </div>
    </article>`;
  }).join('');
}

view.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'add') return addPlayer();
  const p = byId(el.closest('.card')?.dataset.id);
  if (!p) return;
  const d = Number(el.dataset.d);
  if (act === 'level') p.level = Math.min(maxLevel(), Math.max(1, p.level + d));
  else if (act === 'gear') p.gear = Math.max(-20, Math.min(99, p.gear + d));
  else if (act === 'gender') p.gender = p.gender === 'm' ? 'f' : 'm';
  else if (act === 'edit') return openEdit(p);
  buzz(); save(); render();
});

/* ---------- Spieler anlegen / bearbeiten ---------- */
function addPlayer() {
  const used = new Set(state.players.map(p => p.color));
  const p = {
    id: Math.random().toString(36).slice(2, 9),
    name: `Spieler ${state.players.length + 1}`,
    color: COLORS.find(c => !used.has(c)) || COLORS[state.players.length % COLORS.length],
    gender: 'm', races: [], classes: [], level: 1, gear: 0,
  };
  state.players.push(p);
  save(); render();
  openEdit(p, true);
}

const editDlg = $('#edit');
const editName = $('#edit-name');
let editing = null;

function chipHtml(list, selected, iconFor = x => x.id) {
  return list.map(x => `<button type="button" class="chip" data-id="${x.id}" aria-pressed="${selected.includes(x.id)}">${icon(iconFor(x))}${x.name}</button>`).join('');
}
function renderEditChips() {
  $('#edit-gender').innerHTML = chipHtml(GENDERS, [editing.gender], x => x.icon);
  $('#edit-races').innerHTML = chipHtml(RACES, editing.races);
  $('#edit-classes').innerHTML = chipHtml(CLASSES, editing.classes);
}
function openEdit(p, isNew = false) {
  editing = p;
  editName.value = p.name;
  renderEditChips();
  editDlg.showModal();
  if (isNew) { editName.select(); } else { editName.blur(); }
}
// Bis zu zwei Rassen/Klassen (Halbblut, Super-Munchkin); bei einer dritten fliegt die älteste raus.
function toggleIn(arr, id) {
  const i = arr.indexOf(id);
  if (i >= 0) arr.splice(i, 1);
  else { arr.push(id); if (arr.length > 2) arr.shift(); }
}
editDlg.addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (!chip || !editing) return;
  const group = chip.parentElement.id;
  if (group === 'edit-gender') editing.gender = chip.dataset.id;
  if (group === 'edit-races') toggleIn(editing.races, chip.dataset.id);
  if (group === 'edit-classes') toggleIn(editing.classes, chip.dataset.id);
  buzz(); renderEditChips(); save(); render();
});
editName.addEventListener('input', () => {
  if (!editing) return;
  editing.name = editName.value.trim() || 'Spieler';
  save(); render();
});
editDlg.addEventListener('close', () => { editing = null; });
$('#edit-delete').addEventListener('click', () => {
  if (!editing) return;
  const idx = state.players.indexOf(editing);
  const removed = editing;
  state.players.splice(idx, 1);
  editDlg.close(); save(); render();
  toast(`${removed.name} gelöscht`, () => { state.players.splice(idx, 0, removed); save(); render(); });
});

/* ---------- Hinweis mit Rückgängig ---------- */
const toastEl = $('#toast');
let toastTimer = null, toastUndo = null;
function toast(text, undo) {
  $('#toast-text').textContent = text;
  toastUndo = undo;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; toastUndo = null; }, 6000);
}
$('#toast-undo').addEventListener('click', () => {
  toastUndo?.(); toastUndo = null; toastEl.hidden = true; clearTimeout(toastTimer);
});

/* ---------- Display wach halten ---------- */
let wakeLock = null;
const wakeStatus = $('#wake-status');
async function applyWakeLock() {
  if (!('wakeLock' in navigator)) {
    wakeStatus.textContent = 'Wach halten wird von diesem Browser nicht unterstützt.';
    return;
  }
  if (state.settings.wakeLock && document.visibilityState === 'visible') {
    if (wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
      wakeStatus.textContent = '';
    } catch {
      wakeStatus.textContent = 'Wach halten gerade nicht möglich.';
    }
  } else if (wakeLock) {
    await wakeLock.release();
    wakeLock = null;
  }
}
// Wake Lock fällt im Hintergrund weg und wird beim Zurückkehren erneuert.
document.addEventListener('visibilitychange', applyWakeLock);

/* ---------- Einstellungen ---------- */
const setDlg = $('#settings');
const optWake = $('#opt-wake');
const optEpic = $('#opt-epic');
$('#version').textContent = VERSION;
$('#btn-add').addEventListener('click', addPlayer);
$('#btn-settings').addEventListener('click', () => {
  optWake.checked = state.settings.wakeLock;
  optEpic.checked = state.settings.epic;
  setDlg.showModal();
});
optWake.addEventListener('change', () => { state.settings.wakeLock = optWake.checked; save(); applyWakeLock(); });
optEpic.addEventListener('change', () => { state.settings.epic = optEpic.checked; save(); render(); });
$('#btn-newgame').addEventListener('click', () => {
  const backup = state.players.map(p => ({ ...p }));
  state.players.forEach(p => { p.level = 1; p.gear = 0; });
  save(); render(); setDlg.close();
  toast('Neues Spiel gestartet', () => { state.players = backup; save(); render(); });
});

/* ---------- Start ---------- */
render();
applyWakeLock();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
