/**
 * Game.js — top-level orchestrator.
 *
 * Owns the renderer, scene, every system and the game state machine:
 *   menu → playing ⇄ paused → (transition between rooms) → victory | gameover
 *
 * Frame order (playing):
 *   input → camera (view matrix) → player movement + collision → lamps
 *   → shadow uniforms → rooms (animations + puzzle checks) → battery / timer
 *   → interaction prompt → HUD → render (shadow passes + main pass)
 */
import * as THREE from 'three';
import { InputController } from './InputController.js';
import { CameraController } from './CameraController.js';
import { CollisionSystem } from './CollisionSystem.js';
import { Player } from './Player.js';
import { MaterialLibrary } from './MaterialLibrary.js';
import { LightingSystem } from './LightingSystem.js';
import { ShadowSystem } from './ShadowSystem.js';
import { LampController } from './LampController.js';
import { Lamp } from './objects/Lamp.js';
import { GameUI } from './GameUI.js';
import { Timer } from './Timer.js';
import { BatterySystem } from './BatterySystem.js';
import { ScoreSystem } from './ScoreSystem.js';
import { AudioSystem } from './AudioSystem.js';
import { Room1 } from './rooms/Room1.js';
import { Room2 } from './rooms/Room2.js';
import { Room3 } from './rooms/Room3.js';
import { Room4 } from './rooms/Room4.js';
import { ROOM_COUNT } from './config.js';
import { matrixToRows, formatTime } from './utils/helpers.js';

export const DIFFICULTY = {
  easy: { time: 1100, drain: 0.14, ringThreshold: 0.94, coyote: 0.45, label: 'Easy' },
  normal: { time: 900, drain: 0.2, ringThreshold: 0.966, coyote: 0.3, label: 'Normal' },
  hard: { time: 680, drain: 0.26, ringThreshold: 0.982, coyote: 0.2, label: 'Hard' },
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = 'menu';
    this.difficulty = 'normal';

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.input = new InputController(canvas);
    this.cameraCtl = new CameraController(canvas, this.input);
    this.materials = new MaterialLibrary();
    this.shadows = new ShadowSystem();
    this.audio = new AudioSystem();
    this.timer = new Timer();
    this.battery = new BatterySystem();
    this.score = new ScoreSystem();
    // Linearised depth as seen from a light's shadow camera (bright = near the light).
    this.depthMaterial = new THREE.ShaderMaterial({
      uniforms: { uNear: { value: 0.15 }, uFar: { value: 26 } },
      vertexShader: 'varying float vDepth; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uNear; uniform float uFar; varying float vDepth; void main(){ float d = clamp((vDepth-uNear)/(uFar-uNear),0.0,1.0); float v = pow(1.0-d, 2.2); gl_FragColor = vec4(v*1.0, v*0.92, v*0.8, 1.0); }',
    });
    this.showDebug = false;
    this.showDepth = false;
    this.settings = { quality: 'medium', soft: true, shading: 'phong' };

    this.ui = new GameUI({
      start: (d) => this.startGame(d),
      resume: () => this.resume(),
      restart: () => this.restart(),
      quit: () => this.quitToMenu(),
      setting: (k, v) => this.applySetting(k, v),
    });

    this.timer.onExpire = () => this.gameOver('Time ran out. The museum keeps you forever.');
    this.battery.onDepleted = () => this.gameOver('Your lamp battery died and the darkness swallowed you.');
    this.battery.onLowWarning = () => {
      this.audio.play('lowBattery');
      this.ui.toast('⚠ Lamp battery low! Switch it off when not needed (L) or find a battery cell.');
    };

    this.cameraCtl.onLockChange = (locked) => {
      if (!locked && this.state === 'playing' && !this._suppressPause) this.pause();
    };

    window.addEventListener('resize', () => this.onResize());
    this.buildWorld();

    this._last = performance.now();
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ------------------------------------------------------------------
  // World construction
  // ------------------------------------------------------------------
  buildWorld() {
    if (this.scene) this._disposeScene();
    this.scene = new THREE.Scene();
    this.materials.records = [];
    this.collisions = new CollisionSystem();
    this.lighting = new LightingSystem(this.renderer, this.scene);
    this.lighting.quality = this.settings.quality;
    this.lighting.softShadows = this.settings.soft;
    this.renderer.shadowMap.type = this.settings.soft ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    this.player = new Player(this.input, this.cameraCtl, this.collisions);
    this.player.onStep = () => this.audio.play('step');
    this.player.onJump = () => this.audio.play('jump');
    this.player.onLand = () => this.audio.play('land');
    this.player.groundQuery = (x, z) => this.currentRoom.groundSupport(x, z);
    this.player.onFell = () => this.onPlayerFell();

    // Lamps: the player's lamp + the bolted island lamp of Room 3.
    this.lampCtl = new LampController(this);
    this.lampCtl.onMove = () => this.score.registerMove();
    this.lampCtl.onMessage = (t) => this.ui.toast(t, 2.5);
    this.lamp1 = this.lampCtl.add(new Lamp({ id: 1, name: 'Lamp 1 (yours)', materials: this.materials, scene: this.scene, x: 0, z: -2, height: 1.4, accent: 0xffc46b }));
    this.lamp2 = this.lampCtl.add(new Lamp({ id: 2, name: 'Lamp 2 (island)', materials: this.materials, scene: this.scene, x: 0, z: -45.3, height: 1.2, yaw: -Math.PI / 2, pitch: 0, on: false, canCarry: false, accent: 0x58dcff }));
    this.lamp2.available = false;
    this.lighting.registerLamp(this.lamp1);
    this.lighting.registerLamp(this.lamp2);
    this.shadows.setLamps(this.lampCtl.lamps);

    this.rooms = [new Room1(this), new Room2(this), new Room3(this), new Room4(this)].slice(0, ROOM_COUNT);
    for (const r of this.rooms) this.scene.add(r.group);
    this.lamp2.region = { minX: -4.6, maxX: 4.6, minZ: -47.1, maxZ: -43.5, maxHeight: 6 };
    this.lamp2.maxHeight = 6;
    this.lamp1.maxHeight = 6;

    this.roomIndex = 0;
    this.maxRoomReached = 0;
    this.lamp1.region = this.rooms[0].lampRegion;
    const s = this.rooms[0].spawn;
    this.player.teleport(s.x, s.z, s.yaw);
    this.cameraCtl.update(0, this.player.eyePosition);
    this.lampCtl.forceHold(this.lamp1);
    this.updateRoomVisibility();
    this.materials.setMode(this.settings.shading === 'pbr' ? 'phong' : 'pbr');
    this.materials.setMode(this.settings.shading);
    this.roomStartTime = 0;
  }

  _disposeScene() {
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose();
    });
    this.renderer.renderLists.dispose();
  }

  get currentRoom() {
    return this.rooms[this.roomIndex];
  }

  getRaycastTargets() {
    const r = this.currentRoom;
    return r.raycastTargets;
  }

  isSolidFloor(x, z) {
    return this.currentRoom.isSolidFloor(x, z);
  }

  updateRoomVisibility() {
    // Only the current room and its neighbours are drawn (and rendered into shadow maps).
    this.rooms.forEach((r, i) => (r.group.visible = Math.abs(i - this.roomIndex) <= 1));
  }

  // ------------------------------------------------------------------
  // State machine
  // ------------------------------------------------------------------
  startGame(difficulty) {
    this.difficulty = difficulty || 'normal';
    this.audio.init();
    this.audio.startMusic();
    this.resetRun();
    this.ui.hideScreens();
    this.cameraCtl.lock(); // inside the click handler: counts as a user gesture
        // Optional: open the game with ?room=4 to start in a later room (handy for demos and testing).
    const q = Number(new URLSearchParams(location.search).get('room')) - 1;
    if (q > 0 && q < this.rooms.length) this.skipToRoom(q);
    this.showRoomCard(this.roomIndex, () => {
      this.state = 'playing';
      this.timer.start();
      if (this.roomIndex === 0) this.ui.toast('Left click the floor to put the lamp down. Lower it with F and watch the pillar’s shadow.', 6);
      else this.currentRoom.onEnter();
    });
  }

  resetRun() {
    const d = DIFFICULTY[this.difficulty];
    this.buildWorld();
    this.timer.reset(d.time);
    this.battery.reset(d.drain);
    this.score.reset();
    this.player.coyoteTime = d.coyote;
    this.rooms[1].threshold = d.ringThreshold;
    this.ui.resetHints();
    this.ui.showHUD(true);
  }

    /** Open every door before room `n` and place the player at its entrance. */
  skipToRoom(n) {
    for (let i = 0; i < n; i++) {
      const r = this.rooms[i];
      r.solved = true;
      r.door.open();
      r.door.update(10);
    }
    this.score.roomsSolved = n;
    this.roomIndex = n;
    this.maxRoomReached = n;
    this.lamp1.region = this.rooms[n].lampRegion;
    this.updateRoomVisibility();
    const s = this.rooms[n].spawn;
    this.player.teleport(s.x, s.z, s.yaw);
    this.cameraCtl.update(0, this.player.eyePosition);
    this.lampCtl.forceHold(this.lamp1);
  }

  showRoomCard(index, done) {
    this.state = 'transition';
    this.ui.showTransition(this.rooms[index], index + 1);
    this.audio.play('reveal');
    clearTimeout(this._cardTimer);
    this._cardTimer = setTimeout(() => {
      this.ui.hideScreens();
      done();
    }, 2000);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.timer.stop();
    this.ui.showScreen('pause');
    this.cameraCtl.unlock();
  }

  resume() {
    if (this.state === 'playing') {
      // Pointer lock was missing (e.g. refused by the browser): just re-capture.
      this.ui.hideScreens();
      this.cameraCtl.lock();
      return;
    }
    if (this.state !== 'paused') return;
    this.ui.hideScreens();
    this.state = 'playing';
    this.timer.start();
    this.cameraCtl.lock();
  }

  restart() {
    clearTimeout(this._cardTimer);
    this.startGame(this.difficulty);
  }

  quitToMenu() {
    clearTimeout(this._cardTimer);
    this.state = 'menu';
    this.timer.stop();
    this.audio.stopMusic();
    this.ui.showHUD(false);
    this.ui.refreshBest();
    this.ui.showScreen('menu');
    this.cameraCtl.unlock();
  }

  gameOver(reason) {
    if (this.state === 'gameover' || this.state === 'victory') return;
    this.state = 'gameover';
    this.timer.stop();
    this.audio.play('gameover');
    this._suppressPause = true;
    this.cameraCtl.unlock();
    this._suppressPause = false;
    this.ui.showGameOver(reason, `Rooms solved: ${this.score.roomsSolved} / ${ROOM_COUNT} · Moves: ${this.score.moves} · Time played: ${formatTime(this.timer.elapsed)}`);
  }

  victory() {
    if (this.state !== 'playing') return;
    this.state = 'victory';
    this.timer.stop();
    this.audio.play('victory');
    this._suppressPause = true;
    this.cameraCtl.unlock();
    this._suppressPause = false;
    this.lastResult = this.score.compute({ remaining: this.timer.remaining, battery: this.battery.level });
    this.ui.showVictory(this.lastResult, formatTime(this.timer.elapsed));
  }

  onPuzzleSolved(room) {
    this.score.registerRoom(this.timer.elapsed - this.roomStartTime);
        const msgs = [
      'The exit door groans open. Onward to Room 2.',
      'The ring locks in place — the way to Room 3 is open.',
      ROOM_COUNT > 3 ? 'The seal breaks! Another hall waits beyond.' : 'The seal breaks! Walk into the moonlight.',
      'The crystal blazes — the exit opens! Walk into the moonlight.',
    ];
    this.ui.toast(msgs[room.index], 4);
  }

  collectBattery(cell) {
    if (cell.taken) return;
    cell.take();
    this.battery.recharge(cell.amount);
    this.audio.play('battery');
    this.ui.toast(`Battery +${cell.amount}%`);
  }

  onPlayerFell() {
    const room = this.currentRoom;
    this.audio.play('fall');
    this.score.registerFall();
    if (room.falls !== undefined) room.falls++;
    this.timer.penalize(10);
    this.ui.fade(true);
    this.cameraCtl.shake = 1;
    setTimeout(() => {
      const p = room.respawnPoint ? room.respawnPoint() : room.spawn;
      this.player.teleport(p.x, p.z);
      this.ui.fade(false);
      this.ui.toast('You fell into the dark (−10 s). Only shadow is solid!');
    }, 650);
  }

  /** Detect entering a new room through a door. */
  checkRoomChange() {
    const p = this.player.position;
    for (let i = 0; i < this.rooms.length; i++) {
      if (i !== this.roomIndex && this.rooms[i].contains(p.x, p.z, -0.3)) {
        const prev = this.roomIndex;
        this.roomIndex = i;
        this.lamp1.region = this.rooms[i].lampRegion;
        this.updateRoomVisibility();
        // The lamp follows the player into the new room.
        const l1 = this.lamp1;
        if (!l1.held && !this.rooms[i].contains(l1.state.x, l1.state.z)) {
          this.lampCtl.forceHold(l1);
          this.ui.toast('You bring your lamp along.', 2.5);
        }
        if (i > this.maxRoomReached) {
          this.maxRoomReached = i;
          this.roomStartTime = this.timer.elapsed;
          this.ui.resetHints();
          this.rooms[i].onEnter();
          this.timer.stop();
          this.showRoomCard(i, () => {
            this.state = 'playing';
            this.timer.start();
          });
        }
        this._prevRoom = prev;
        break;
      }
    }
    // Close the previous door behind the player once they are inside.
    if (this.roomIndex > 0) {
      const prevRoom = this.rooms[this.roomIndex - 1];
      if (prevRoom.door.targetOpen && p.z < this.currentRoom.z0 - 2.0) {
        prevRoom.door.close();
        this.audio.play('door');
      }
    }
  }

  // ------------------------------------------------------------------
  // Interaction
  // ------------------------------------------------------------------
  findInteractable() {
    const eye = this.player.eyePosition;
    const look = this.cameraCtl.getLookDir(new THREE.Vector3());
    let best = null;
    let bestScore = -Infinity;
    for (const it of this.currentRoom.interactables) {
      const label = it.label();
      if (!label) continue;
      const to = it.position.clone().sub(eye);
      const d = to.length();
      if (d > it.radius) continue;
      const facing = to.normalize().dot(look);
      if (facing < 0.55) continue;
      const score = facing - d * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = { it, label };
      }
    }
    return best;
  }

  // ------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------
  applySetting(key, value) {
    switch (key) {
      case 'quality':
        this.settings.quality = value;
        this.lighting.setQuality(value);
        break;
      case 'soft':
        this.settings.soft = value;
        this.lighting.setSoftShadows(value);
        break;
      case 'shading':
        this.settings.shading = value;
        this.materials.setMode(value);
        break;
      case 'sensitivity':
        this.cameraCtl.sensitivity = 0.0022 * value;
        break;
      case 'music':
        this.audio.setMusicVolume(value);
        break;
      case 'sfx':
        this.audio.setSfxVolume(value);
        break;
    }
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.cameraCtl.resize(w, h);
  }

  // ------------------------------------------------------------------
  // Main loop
  // ------------------------------------------------------------------
  frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this.step(dt);
    this.render();
    this._fpsAcc += dt;
    this._fpsFrames++;
    if (this._fpsAcc > 0.5) {
      this.ui.setFPS(this._fpsFrames / this._fpsAcc);
      this._fpsAcc = 0;
      this._fpsFrames = 0;
    }
  }

  step(dt) {
    if (this.testHook) this.testHook(dt); // automated tests only
    const playing = this.state === 'playing';
    const input = this.input;

    if (playing) {
      if (input.pressed('KeyP')) this.pause();
      if (input.pressed('KeyM')) {
        this.audio.setMuted(!this.audio.muted);
        this.ui.toast(this.audio.muted ? 'Sound muted' : 'Sound on', 1.5);
      }
      if (input.pressed('KeyH')) this.ui.toggleHelp((l) => this.currentRoom.hint(l));
      if (input.pressed('KeyI')) this.showDebug = !this.showDebug;
      if (input.pressed('KeyK')) {
        this.showDepth = !this.showDepth;
        this.ui.setDepthLabel(this.showDepth);
      }
    }

    // Player + camera.
    this.player.frozen = !playing || this.lampCtl.dragging;
    if (playing || this.state === 'transition') this.player.update(playing ? dt : 0);
    this.cameraCtl.update(dt, this.player.eyePosition);

    // Lamps (input only while playing).
    this.lampCtl.update(dt, playing);
    const lit = this.lampCtl.availableLamps().filter((l) => l.on).length;
    const power = this.battery.powerFactor;
    for (const l of this.lampCtl.lamps) {
      l.setPower(power);
      l.flicker = this.battery.isLow ? 1 : 0;
    }
    this.shadows.update(dt);

    // Rooms: animate every visible room so doors/rings keep moving.
    const active = playing || this.state === 'transition' || this.state === 'paused';
    if (active && this.state !== 'paused') {
      this.rooms.forEach((r, i) => {
        if (r.group.visible) r.update(dt);
      });
    }

    if (playing) {
      this.battery.update(dt, lit);
      this.timer.update(dt);
      this.checkRoomChange();

      const hit = this.findInteractable();
      if (hit) {
        const actionable = !(hit.label.startsWith('Sealed'));
        this.ui.setPrompt(hit.label, actionable);
        if (input.pressed('KeyE')) hit.it.action();
      } else {
        this.ui.setPrompt(null);
      }

      const room = this.currentRoom;
      this.ui.updateHUD(
        {
          roomIndex: room.index,
          roomName: room.name.split('—')[1].trim(),
          status: room.puzzleStatus(),
          time: this.timer.remaining,
          battery: this.battery.level,
          batteryLow: this.battery.isLow,
          moves: this.score.moves,
          lamp: this.lampCtl.selected,
          lampCount: this.lampCtl.availableLamps().length,
          hintFn: (l) => room.hint(l),
        },
        dt
      );
      this.updateDebugOverlay();

      // If the mouse is not captured while playing, ask for a click (not in automated tests).
      this._unlockedFor = this.cameraCtl.isLocked || this.testMode ? 0 : (this._unlockedFor || 0) + dt;
      if (this._unlockedFor > 0.6 && document.getElementById('click-to-play').classList.contains('hidden')) this.ui.showScreen('click-to-play');
      if (this.cameraCtl.isLocked && !document.getElementById('click-to-play').classList.contains('hidden')) this.ui.hideScreens();
    }
    input.endFrame();
  }

  updateDebugOverlay() {
    if (!this.showDebug) {
      this.ui.setDebug(null);
      return;
    }
    const lamp = this.lampCtl.selected;
    const cam = this.cameraCtl.camera;
    const rows = (m) => matrixToRows(m).map((r) => '  ' + r).join('\n');
    const pillarShaft = this.rooms[0].pillar.group.children[12] || this.rooms[0].pillar.group.children[0];
    this.ui.setDebug(
      `MODEL matrix — ${lamp.name} head (T·Ry·Rx)\n${rows(lamp.tiltPivot.matrixWorld)}\n\n` +
        `MODEL matrix — pillar shaft (T·S)\n${rows(pillarShaft.matrixWorld)}\n\n` +
        `VIEW matrix (camera.matrixWorldInverse)\n${rows(cam.matrixWorldInverse)}\n\n` +
        `PROJECTION matrix (perspective, fov ${cam.fov}°)\n${rows(cam.projectionMatrix)}\n\n` +
        `Shadow map: ${lamp.spot.shadow.mapSize.x}² · ${this.settings.soft ? 'PCF soft r=' + lamp.spot.shadow.radius : 'basic (hard)'}\n` +
        `Draw calls: ${this.renderer.info.render.calls} · Triangles: ${this.renderer.info.render.triangles}`
    );
  }

  render() {
    const r = this.renderer;
    r.setScissorTest(false);
    r.setViewport(0, 0, window.innerWidth, window.innerHeight);
    r.render(this.scene, this.cameraCtl.camera);

    // Optional: the scene seen from the selected spotlight's shadow camera (depth).
    if (this.showDepth && this.state === 'playing') {
      const lamp = this.lampCtl.selected;
      const sc = lamp.spot.shadow.camera;
      const size = 256;
      const x = window.innerWidth - size - 16;
      const y = window.innerHeight - size - 190;
      this.scene.overrideMaterial = this.depthMaterial;
      const bg = this.scene.background;
      const fog = this.scene.fog;
      this.scene.background = new THREE.Color(0x000000);
      this.scene.fog = null;
      r.setScissorTest(true);
      r.setScissor(x, y, size, size);
      r.setViewport(x, y, size, size);
      const shadowsOn = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false;
      r.render(this.scene, sc);
      r.shadowMap.autoUpdate = shadowsOn;
      r.setScissorTest(false);
      this.scene.overrideMaterial = null;
      this.scene.background = bg;
      this.scene.fog = fog;
    }
  }
}
