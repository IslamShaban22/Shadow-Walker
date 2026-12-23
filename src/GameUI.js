/**
 * GameUI.js — menus, HUD and overlays (owner: Islam Shaaban).
 * Pure DOM: the game calls methods here; buttons call back into the game
 * through the `handlers` object.
 */
import { formatTime, deg, store } from './utils/helpers.js';
import { ROOM_COUNT } from './config.js';
import { LAMP_COLORS } from './objects/Lamp.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['menu', 'instructions', 'settings', 'pause', 'transition', 'victory', 'gameover', 'click-to-play', 'loading'];

export class GameUI {
  constructor(handlers) {
    this.h = handlers;
    this.returnTo = 'menu';
    this.toastTimer = 0;
    this.helpOpen = false;
    this.hintLevel = 0;
    this.lwCtx = $('lw-canvas').getContext('2d');

    $('btn-start').onclick = () => this.h.start(this.difficulty());
    $('btn-instructions').onclick = () => this.open('instructions', 'menu');
    $('btn-settings').onclick = () => this.open('settings', 'menu');
    $('btn-resume').onclick = () => this.h.resume();
    $('btn-restart').onclick = () => this.h.restart();
    $('btn-pause-instr').onclick = () => this.open('instructions', 'pause');
    $('btn-pause-settings').onclick = () => this.open('settings', 'pause');
    $('btn-quit').onclick = () => this.h.quit();
    $('btn-again').onclick = () => this.h.restart();
    $('btn-retry').onclick = () => this.h.restart();
    $('click-to-play').onclick = () => this.h.resume();
    document.querySelectorAll('.btn.back').forEach((b) => (b.onclick = () => this.showScreen(this.returnTo)));
    document.querySelectorAll('.btn.to-menu').forEach((b) => (b.onclick = () => this.h.quit()));

    $('set-quality').onchange = (e) => this.h.setting('quality', e.target.value);
    $('set-soft').onchange = (e) => this.h.setting('soft', e.target.checked);
    $('set-shading').onchange = (e) => this.h.setting('shading', e.target.value);
    $('set-sens').oninput = (e) => this.h.setting('sensitivity', parseFloat(e.target.value));
    $('set-music').oninput = (e) => this.h.setting('music', parseFloat(e.target.value));
    $('set-sfx').oninput = (e) => this.h.setting('sfx', parseFloat(e.target.value));
    $('set-fps').onchange = (e) => $('fps').classList.toggle('hidden', !e.target.checked);
    this.refreshBest();
  }

  difficulty() {
    const el = document.querySelector('input[name=difficulty]:checked');
    return el ? el.value : 'normal';
  }

  refreshBest() {
    const b = store.get('shadowwalker.best', 0);
    $('best-score').textContent = b ? b.toLocaleString() : '—';
  }

  open(name, returnTo) {
    this.returnTo = returnTo;
    this.showScreen(name);
  }

  showScreen(name) {
    for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  }

  hideScreens() {
    for (const s of SCREENS) $(s).classList.add('hidden');
  }

  showHUD(v) {
    $('hud').classList.toggle('hidden', !v);
  }

  fade(on) {
    $('fade').classList.toggle('on', on);
  }

  toast(text, seconds = 3.5) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    this.toastTimer = seconds;
  }

  setPrompt(label, actionable) {
    const p = $('prompt');
    const ch = $('crosshair');
    if (!label) {
      p.classList.add('hidden');
      ch.classList.remove('active');
      return;
    }
    p.classList.remove('hidden');
    p.classList.toggle('info', !actionable);
    p.innerHTML = actionable ? `<kbd>E</kbd>${label}` : label;
    ch.classList.toggle('active', actionable);
  }

  toggleHelp(hintFn) {
    if (!this.helpOpen) {
      this.helpOpen = true;
    } else {
      this.hintLevel++;
      if (this.hintLevel > 4) {
        this.helpOpen = false;
        this.hintLevel = 0;
      }
    }
    $('help-panel').classList.toggle('hidden', !this.helpOpen);
    if (this.helpOpen) $('hint-text').textContent = hintFn(this.hintLevel);
  }

  resetHints() {
    this.hintLevel = 0;
    this.helpOpen = false;
    $('help-panel').classList.add('hidden');
  }

  showTransition(room, num) {
    $('tr-num').textContent = `ROOM ${num} / ${ROOM_COUNT}`
    $('tr-name').textContent = room.name.split('—')[1].trim();
    $('tr-sub').textContent = room.subtitle;
    this.showScreen('transition');
  }

  /** Per-frame HUD refresh. */
  updateHUD(s, dt) {
    $('room-num').textContent = `ROOM ${s.roomIndex + 1} / ${ROOM_COUNT}`;
    $('room-name').textContent = s.roomName;
    $('puzzle-status').textContent = s.status;
    const timer = $('timer');
    timer.textContent = formatTime(s.time);
    timer.classList.toggle('urgent', s.time < 60);
    const pct = Math.max(0, s.battery);
    $('battery-fill').style.width = `${pct}%`;
    $('battery-fill').classList.toggle('low', s.batteryLow);
    $('battery-pct').textContent = `${Math.ceil(pct)}%`;
    $('battery-warning').classList.toggle('hidden', !s.batteryLow);
    $('vignette').classList.toggle('danger', s.batteryLow || s.time < 30);
    $('moves').textContent = s.moves;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) $('toast').classList.add('hidden');
    }
    if (this.helpOpen && s.hintFn) $('hint-text').textContent = s.hintFn(this.hintLevel);
    this.updateLampWidget(s.lamp, s.lampCount);
  }

  updateLampWidget(lamp, lampCount) {
    if (!lamp) return;
    $('lw-name').textContent = lamp.name;
    $('lw-state').textContent = lamp.held ? 'CARRIED' : lamp.canCarry ? 'PLACED' : 'REMOTE';
    $('lw-height').textContent = `${lamp.state.h.toFixed(2)} m`;
    let yaw = deg(lamp.state.yaw) % 360;
    if (yaw < 0) yaw += 360;
    $('lw-yaw').textContent = `${Math.round(yaw)}°`;
    $('lw-pitch').textContent = `${Math.round(deg(lamp.state.pitch))}°`;
    const col = LAMP_COLORS[lamp.colorIndex];
    $('lw-color').innerHTML = `<span class="swatch" style="background:#${col.hex.toString(16).padStart(6, '0')}"></span>${col.name}`;
    const oo = $('lw-onoff');
    oo.textContent = lamp.on ? 'ON' : 'OFF';
    oo.classList.toggle('off', !lamp.on);
    $('lw-hint').textContent = lampCount > 1 ? 'Tab: switch lamp · L: on/off · C: colour' : 'L: on/off · C: colour · V: beam guide';

    // Mini diagram: left = top view (yaw arrow), right = side view (height + tilt).
    const c = this.lwCtx;
    c.clearRect(0, 0, 150, 80);
    const hex = `#${col.hex.toString(16).padStart(6, '0')}`;
    c.strokeStyle = 'rgba(243,192,106,0.35)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(38, 40, 30, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'rgba(155,145,127,0.8)';
    c.font = '9px sans-serif';
    c.fillText('N', 35, 9);
    const ya = lamp.state.yaw;
    const dx = -Math.sin(ya);
    const dz = -Math.cos(ya);
    c.strokeStyle = hex;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(38, 40);
    c.lineTo(38 + dx * 26, 40 + dz * 26);
    c.stroke();
    c.fillStyle = hex;
    c.beginPath();
    c.arc(38, 40, 4, 0, Math.PI * 2);
    c.fill();
    // Side view.
    const gx = 82;
    const gy = 74;
    c.strokeStyle = 'rgba(155,145,127,0.6)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(gx - 4, gy);
    c.lineTo(146, gy);
    c.stroke();
    const hh = Math.min(66, (lamp.state.h / 6) * 66);
    c.strokeStyle = '#b08d57';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(gx + 6, gy);
    c.lineTo(gx + 6, gy - hh);
    c.stroke();
    const p = lamp.state.pitch;
    c.strokeStyle = hex;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(gx + 6, gy - hh);
    c.lineTo(gx + 6 + Math.cos(p) * 40, gy - hh - Math.sin(p) * 40);
    c.stroke();
    c.fillStyle = hex;
    c.beginPath();
    c.arc(gx + 6, gy - hh, 3.5, 0, Math.PI * 2);
    c.fill();
  }

  setDebug(text) {
    const el = $('debug-overlay');
    el.classList.toggle('hidden', !text);
    if (text) el.textContent = text;
  }

  setDepthLabel(v) {
    $('depth-label').classList.toggle('hidden', !v);
  }

  setFPS(fps) {
    $('fps').textContent = `${fps.toFixed(0)} FPS`;
  }

  showVictory(result, extra) {
    $('grade').textContent = result.grade;
    $('score-total').textContent = result.total.toLocaleString();
    const rows = result.parts.map((p) => `<tr><td>${p.label}</td><td>${p.value >= 0 ? '+' : ''}${p.value.toLocaleString()}</td></tr>`);
    rows.push(`<tr class="total"><td>Final score</td><td>${result.total.toLocaleString()}</td></tr>`);
    $('score-table').innerHTML = rows.join('');
    $('score-best').textContent = result.isBest ? '★ New best score!' : `Best: ${result.best.toLocaleString()} · Completion time ${extra}`;
    this.refreshBest();
    this.showScreen('victory');
  }

  showGameOver(reason, stats) {
    $('go-reason').textContent = reason;
    $('go-stats').textContent = stats;
    this.showScreen('gameover');
  }
}
