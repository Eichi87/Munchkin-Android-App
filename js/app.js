'use strict';
const VERSION = '0.1.0';
const STORE_KEY = 'munchkin.v1';

/* ---------- Zustand (lokal gespeichert) ---------- */
const defaults = { settings: { wakeLock: true, epic: false }, players: [] };
function load() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(STORE_KEY)) }; }
  catch { return structuredClone(defaults); }
}
const state = load();
state.settings = { ...defaults.settings, ...state.settings };
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

/* ---------- Display wach halten ---------- */
let wakeLock = null;
const wakeStatus = document.getElementById('wake-status');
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
    } catch (e) {
      wakeStatus.textContent = 'Wach halten gerade nicht möglich.';
    }
  } else if (wakeLock) {
    await wakeLock.release();
    wakeLock = null;
  }
}
// Wake Lock fällt beim Wechsel in den Hintergrund weg und wird beim Zurückkehren erneuert.
document.addEventListener('visibilitychange', applyWakeLock);

/* ---------- Einstellungen ---------- */
const dlg = document.getElementById('settings');
const btnSettings = document.getElementById('btn-settings');
const optWake = document.getElementById('opt-wake');
const optEpic = document.getElementById('opt-epic');
document.getElementById('version').textContent = VERSION;

btnSettings.addEventListener('click', () => {
  optWake.checked = state.settings.wakeLock;
  optEpic.checked = state.settings.epic;
  dlg.showModal();
  btnSettings.setAttribute('aria-expanded', 'true');
});
dlg.addEventListener('close', () => btnSettings.setAttribute('aria-expanded', 'false'));
optWake.addEventListener('change', () => { state.settings.wakeLock = optWake.checked; save(); applyWakeLock(); });
optEpic.addEventListener('change', () => { state.settings.epic = optEpic.checked; save(); });

/* ---------- Start ---------- */
applyWakeLock();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
