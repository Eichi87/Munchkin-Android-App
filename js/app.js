'use strict';
const VERSION = '0.5.0';
const STORE_KEY = 'munchkin.v1';

/* ---------- Regeln ---------- */
const COLORS = ['#e8b04b', '#4fb3bf', '#d46a8c', '#8f7ad6', '#8fbf4f', '#d9824b'];
const maxLevel = () => (state.settings.epic ? 20 : 10);
// 'won' = Siegstufe erreicht, 'warn' = eine Stufe davor (9 bzw. 19)
// Spieler, dessen Warnstufe gerade erreicht wurde: nur dann einmal aufleuchten
let flashId = null;
const levelState = p => (p.level >= maxLevel() ? 'won' : p.level === maxLevel() - 1 ? 'warn' : '');
const clampLevel = v => Math.min(maxLevel(), Math.max(1, v));
const clampBonus = v => Math.max(-20, Math.min(99, v));

/* ---------- Zustand (lokal gespeichert) ---------- */
// mode: 'table' = ein Gerät für alle, 'solo' = jeder trackt sich selbst auf dem eigenen Handy
const defaults = {
  settings: { wakeLock: true, epic: false, mode: 'solo', modeChosen: false },
  players: [],
  solo: { id: 'me', name: 'Ich', color: '#e8b04b', level: 1, gear: 0 },
  fight: null,
};
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    const settings = { ...defaults.settings, ...s.settings };
    // Solo ist Standard, solange niemand den Modus bewusst gewählt hat.
    if (!settings.modeChosen) settings.mode = 'solo';
    return {
      settings,
      players: Array.isArray(s.players) ? s.players : [],
      solo: { ...defaults.solo, ...s.solo },
      fight: s.fight || null,
    };
  } catch { return structuredClone(defaults); }
}
const state = load();
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
const byId = id => (id === 'me' ? state.solo : state.players.find(p => p.id === id));
const power = p => p.level + p.gear;
const buzz = () => navigator.vibrate?.(8);

/* ---------- Kleine DOM-Helfer ---------- */
const $ = sel => document.querySelector(sel);
const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const signed = n => (n > 0 ? `+${n}` : `${n}`);
const stepper = (act, value, label, ico, cls = '') => `
  <div class="stepper ${cls}" aria-label="${label}">
    ${ico ? `<span class="lbl">${icon(ico)}</span>` : ''}
    <button class="step" data-act="${act}" data-d="-1" aria-label="${label} runter">${icon('minus')}</button>
    <span class="val">${value}</span>
    <button class="step" data-act="${act}" data-d="1" aria-label="${label} hoch">${icon('plus')}</button>
  </div>`;

/* ---------- Ansichten ---------- */
const view = $('#view');
function render() {
  renderView();
  flashId = null;
}
function renderView() {
  const mode = state.fight ? 'fight' : state.settings.mode;
  document.body.dataset.view = mode;
  if (mode === 'fight') return renderFight();
  if (mode === 'solo') return renderSolo();
  renderTable();
}

function renderTable() {
  if (!state.players.length) {
    view.innerHTML = `
      <section class="empty">
        <button class="big-add" data-act="add" aria-label="Ersten Spieler hinzufügen">${icon('plus')}</button>
        <div>Spieler hinzufügen</div>
      </section>`;
    return;
  }
  view.innerHTML = state.players.map(p => {
    const ls = levelState(p);
    return `
    <article class="card ${ls}${flashId === p.id ? ' flash' : ''}" data-id="${p.id}">
      <div class="card-head">
        <button class="who" data-act="edit" aria-label="${esc(p.name)} bearbeiten">
          <span class="dot" style="background:${p.color}"></span>
          <span class="name">${esc(p.name)}</span>
          ${ls === 'won' ? icon('crown', 'crown') : ''}
          ${ls === 'warn' ? `<span class="warn-badge">${icon('alert')} noch 1</span>` : ''}
        </button>
        <button class="fight-btn" data-act="fight" aria-label="Kampf für ${esc(p.name)}">${icon('sword')}</button>
      </div>
      <div class="card-body">
        ${stepper('level', p.level, 'Stufe', 'level')}
        ${stepper('gear', p.gear, 'Ausrüstung', 'gear', 'muted')}
        <div class="power" aria-label="Gesamtstärke ${power(p)}">${icon('power')}<span class="num">${power(p)}</span></div>
      </div>
    </article>`;
  }).join('');
}

function renderSolo() {
  const p = state.solo;
  const ls = levelState(p);
  const stats = `
    <div class="stats">
      <div class="stat lvl"><span class="num">${p.level}</span><span class="cap">${icon('level')} Stufe</span></div>
      <div class="stat pow"><span class="num">${power(p)}</span><span class="cap">${icon('power')} Stärke</span></div>
    </div>
    ${ls === 'warn' ? `<div class="warn-line">${icon('alert')} Noch 1 Stufe zum Sieg</div>` : ''}
    ${ls === 'won' ? `<div class="won-line">${icon('crown')} Gewonnen</div>` : ''}`;
  view.innerHTML = `
    <section class="solo ${ls}${flashId === 'me' ? ' flash' : ''}" data-id="me">
      <div class="mine">${stats}</div>
      <div class="solo-rows">
        <div class="solo-row"><span class="cap">${icon('level')} Stufe</span>${stepper('level', p.level, 'Stufe', '', 'big')}</div>
        <div class="solo-row"><span class="cap">${icon('gear')} Ausrüstung</span>${stepper('gear', p.gear, 'Ausrüstung', '', 'big muted')}</div>
      </div>
      <div class="solo-foot">
        <button class="solo-name" data-act="edit">${esc(p.name)}</button>
        <button class="cta" data-act="fight">${icon('sword')} Kampf</button>
      </div>
    </section>`;
}

/* ---------- Kampf ---------- */
function startFight(pid) {
  // bonus/monsterBonus gelten für die ganze Seite, heroBonus/helperBonus und m.bonus für einzelne Figuren.
  state.fight = { pid, helper: null, helperPower: 0, heroBonus: 0, helperBonus: 0, bonus: 0, monsterBonus: 0, monsters: [{ level: 1, bonus: 0 }] };
  save(); render();
}
function fightSums(f) {
  const hero = byId(f.pid);
  const helper = f.helper ? byId(f.helper) : null;
  f.heroBonus ??= 0; f.helperBonus ??= 0; f.monsterBonus ??= 0;
  const heroSide = power(hero) + f.heroBonus + (helper ? power(helper) + f.helperBonus : f.helperPower) + f.bonus;
  const monsterSide = f.monsters.reduce((s, m) => s + m.level + m.bonus, 0) + f.monsterBonus;
  return { hero, helper, heroSide, monsterSide, diff: heroSide - monsterSide };
}
function renderFight() {
  const f = state.fight;
  const { hero, helper, heroSide, monsterSide, diff } = fightSums(f);
  if (!hero) { state.fight = null; save(); return render(); }
  // Gleichstand gewinnt das Monster.
  const wins = diff > 0;
  const others = state.settings.mode === 'table' ? state.players.filter(p => p.id !== f.pid) : [];
  const helperUi = state.settings.mode === 'table'
    ? (others.length ? `<div class="helpers">${icon('helper', 'lbl-ico')}${others.map(p => `
        <button class="chip" data-act="helper" data-pid="${p.id}" aria-pressed="${f.helper === p.id}">
          <span class="dot" style="background:${p.color}"></span>${esc(p.name)} <span class="dim">${power(p)}</span>
        </button>`).join('')}</div>` : '')
    : `<div class="frow"><span class="cap">${icon('helper')} Helfer</span>${stepper('helperPower', f.helperPower, 'Helfer-Stärke', '')}</div>`;
  const who = p => `<span class="who-static"><span class="dot" style="background:${p.color}"></span>${esc(p.name)} <span class="dim">${power(p)}</span></span>`;

  view.innerHTML = `
    <section class="fight">
      <div class="fight-top">
        <button class="icon-btn" data-act="fight-close" aria-label="Kampf abbrechen">${icon('close')}</button>
        <span class="fight-title">Kampf</span>
        <span style="width:48px"></span>
      </div>

      <div class="side hero">
        <div class="side-head">
          <span class="who-static">${icon('helper', 'lbl-ico')} Munchkins</span>
          <span class="side-total">${heroSide}</span>
        </div>
        <div class="frow">${who(hero)}${stepper('heroBonus', signed(f.heroBonus), `Bonus ${esc(hero.name)}`, 'power', 'muted')}</div>
        ${helper ? `<div class="frow">
            <button class="who-static helper-x" data-act="helper" data-pid="${helper.id}" aria-label="Helfer ${esc(helper.name)} entfernen">${icon('close', 'lbl-ico')}<span class="dot" style="background:${helper.color}"></span>${esc(helper.name)} <span class="dim">${power(helper)}</span></button>
            ${stepper('helperBonus', signed(f.helperBonus), `Bonus ${esc(helper.name)}`, 'power', 'muted')}
          </div>` : helperUi}
        <div class="frow side-bonus"><span class="cap">Bonus für alle</span>${stepper('bonus', signed(f.bonus), 'Bonus für alle Munchkins', 'power', 'muted')}</div>
      </div>

      <div class="verdict ${wins ? 'good' : 'bad'}" role="status">
        <span class="verdict-num">${signed(diff)}</span>
        <span class="verdict-text">${wins ? 'gewinnt' : diff === 0 ? 'Gleichstand: Monster gewinnt' : 'zu schwach'}</span>
      </div>

      <div class="side monster">
        <div class="side-head">
          <span class="who-static">${icon('monster', 'lbl-ico')} Monster</span>
          <span class="side-total">${monsterSide}</span>
        </div>
        ${f.monsters.map((m, i) => `
          <div class="mon" data-mi="${i}">
            ${stepper('mlevel', m.level, 'Monsterstufe', 'level')}
            ${stepper('mbonus', signed(m.bonus), 'Monsterbonus', 'power', 'muted')}
            ${f.monsters.length > 1 ? `<button class="step" data-act="mremove" aria-label="Monster entfernen">${icon('close')}</button>` : ''}
          </div>`).join('')}
        <div class="frow side-bonus"><span class="cap">Bonus für alle</span>${stepper('monsterBonus', signed(f.monsterBonus), 'Bonus für alle Monster', 'power', 'muted')}</div>
        <button class="text-btn add-mon" data-act="madd">${icon('plus', 'ico')} Monster</button>
      </div>

      <div class="fight-actions">
        <button class="text-btn" data-act="flee">Weglaufen</button>
        <button class="cta ${wins ? '' : 'off'}" data-act="win">${icon('crown')} Besiegt +${f.monsters.length}</button>
      </div>
    </section>`;
}

function endFight(won) {
  const f = state.fight;
  const hero = byId(f.pid);
  const before = hero.level;
  if (won) hero.level = clampLevel(hero.level + f.monsters.length);
  if (levelState(hero) === 'warn' && hero.level > before) { flashId = hero.id; navigator.vibrate?.([60, 60, 60]); }
  const undoFight = structuredClone(f);
  state.fight = null;
  save(); render();
  const msg = won ? `${hero.name}: Stufe ${before} → ${hero.level}` : 'Kampf beendet';
  toast(msg, () => { hero.level = before; state.fight = undoFight; save(); render(); });
}

/* ---------- Eingaben ---------- */
view.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const d = Number(el.dataset.d);
  const f = state.fight;

  if (act === 'add') return addPlayer();
  if (f) {
    const m = f.monsters[Number(el.closest('.mon')?.dataset.mi)];
    if (act === 'fight-close') { state.fight = null; }
    else if (act === 'helper') { f.helper = f.helper === el.dataset.pid ? null : el.dataset.pid; f.helperBonus = 0; }
    else if (act === 'heroBonus') { f.heroBonus = clampBonus(f.heroBonus + d); }
    else if (act === 'helperBonus') { f.helperBonus = clampBonus(f.helperBonus + d); }
    else if (act === 'monsterBonus') { f.monsterBonus = clampBonus(f.monsterBonus + d); }
    else if (act === 'helperPower') { f.helperPower = Math.max(0, Math.min(99, f.helperPower + d)); }
    else if (act === 'bonus') { f.bonus = clampBonus(f.bonus + d); }
    else if (act === 'mlevel') { m.level = Math.max(1, Math.min(99, m.level + d)); }
    else if (act === 'mbonus') { m.bonus = clampBonus(m.bonus + d); }
    else if (act === 'madd') { f.monsters.push({ level: 1, bonus: 0 }); }
    else if (act === 'mremove') { f.monsters.splice(Number(el.closest('.mon').dataset.mi), 1); }
    else if (act === 'win') { buzz(); return endFight(true); }
    else if (act === 'flee') { return endFight(false); }
    buzz(); save(); return render();
  }

  const p = byId(el.closest('[data-id]')?.dataset.id);
  if (!p) return;
  if (act === 'level') {
    p.level = clampLevel(p.level + d);
    if (levelState(p) === 'warn' && d > 0) { flashId = p.id; navigator.vibrate?.([60, 60, 60]); }
  }
  else if (act === 'gear') p.gear = clampBonus(p.gear + d);
  else if (act === 'edit') return openEdit(p);
  else if (act === 'fight') return startFight(p.id);
  buzz(); save(); render();
});

/* ---------- Spieler anlegen / bearbeiten ---------- */
function addPlayer() {
  const used = new Set(state.players.map(p => p.color));
  const p = {
    id: Math.random().toString(36).slice(2, 9),
    name: `Spieler ${state.players.length + 1}`,
    color: COLORS.find(c => !used.has(c)) || COLORS[state.players.length % COLORS.length],
    level: 1, gear: 0,
  };
  state.players.push(p);
  save(); render();
  openEdit(p, true);
}

const editDlg = $('#edit');
const editName = $('#edit-name');
let editing = null;

function openEdit(p, isNew = false) {
  editing = p;
  editName.value = p.name;
  $('#edit-delete').hidden = p.id === 'me';
  editDlg.showModal();
  if (isNew) { editName.select(); } else { editName.blur(); }
}
editName.addEventListener('input', () => {
  if (!editing) return;
  editing.name = editName.value.trim() || 'Spieler';
  save(); render();
});
editDlg.addEventListener('close', () => { editing = null; });
$('#edit-delete').addEventListener('click', () => {
  if (!editing || editing.id === 'me') return;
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
const modeChips = $('#opt-mode');
function renderModeChips() {
  modeChips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.mode === state.settings.mode));
}
modeChips.addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (!c) return;
  state.settings.mode = c.dataset.mode;
  state.settings.modeChosen = true;
  state.fight = null;
  toastEl.hidden = true; toastUndo = null;
  buzz(); save(); renderModeChips(); render();
});
$('#version').textContent = VERSION;
$('#btn-add').addEventListener('click', addPlayer);
$('#btn-settings').addEventListener('click', () => {
  optWake.checked = state.settings.wakeLock;
  optEpic.checked = state.settings.epic;
  renderModeChips();
  checkBlack();
  setDlg.showModal();
});
optWake.addEventListener('change', () => { state.settings.wakeLock = optWake.checked; save(); applyWakeLock(); });
optEpic.addEventListener('change', () => { state.settings.epic = optEpic.checked; save(); render(); });
$('#btn-newgame').addEventListener('click', () => {
  const backup = structuredClone({ players: state.players, solo: state.solo, fight: state.fight });
  [...state.players, state.solo].forEach(p => { p.level = 1; p.gear = 0; });
  state.fight = null;
  save(); render(); setDlg.close();
  toast('Neues Spiel gestartet', () => { Object.assign(state, backup); save(); render(); });
});


/* ---------- OLED-Test ---------- */
// Prüft, ob die Hintergründe wirklich #000000 sind, und zeigt dann eine komplett schwarze Fläche.
const oled = $('#oled-test');
const oledHint = $('#oled-hint');
let oledTimer = null;
function checkBlack() {
  const els = [document.documentElement, document.body, setDlg, oled];
  const bad = els.filter(el => getComputedStyle(el).backgroundColor !== 'rgb(0, 0, 0)');
  const meta = document.querySelector('meta[name="theme-color"]').content.toLowerCase();
  const ok = !bad.length && meta === '#000000';
  const out = $('#oled-check');
  out.className = 'check center ' + (ok ? 'ok' : 'bad');
  out.textContent = ok ? 'Hintergrund ist reines Schwarz (#000000) ✓' : 'Achtung: nicht überall reines Schwarz';
}
$('#btn-oled').addEventListener('click', () => {
  checkBlack();
  setDlg.close();
  oled.hidden = false;
  oledHint.classList.remove('gone');
  oled.requestFullscreen?.().catch(() => {});
  clearTimeout(oledTimer);
  oledTimer = setTimeout(() => oledHint.classList.add('gone'), 3000);
});
oled.addEventListener('click', () => {
  oled.hidden = true;
  clearTimeout(oledTimer);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
});

/* ---------- Start ---------- */
render();
applyWakeLock();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
