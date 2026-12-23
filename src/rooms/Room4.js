/**
 * Room4.js — THE MIRROR GALLERY (hard).
 *
 * Concept: the law of reflection  r = d − 2 (d·n) n.
 * Two standing mirrors can be turned (E = clockwise, Q = back, 10° per press).
 * The lamp's beam must bounce off BOTH mirrors and strike the crystal that is
 * hidden behind the half-wall. Held for ~1.2 s, the crystal opens the exit.
 * Direct light and single bounces do not count, so the mirrors are required.
 */
import * as THREE from 'three';
import { BaseRoom, WALL_T } from './BaseRoom.js';
import { Door } from '../objects/Door.js';
import { HiddenSymbol, Glyphs } from '../objects/HiddenSymbol.js';
import { BatteryCell } from '../objects/BatteryCell.js';
import { makePlaque } from './Room1.js';
import { worldPlane } from '../utils/helpers.js';
import { traceBeam, segmentHitsColumn } from '../utils/mirrors.js';

const STEP = Math.PI / 18; // 10° per press
const MIRROR_Y = 1.55;
const TURN_SPEED = Math.PI / 9; // 20° per second while E or Q is held (lower = slower)
const RECEPTOR = { x: -2.2, z: -81.9 };

class Mirror {
  constructor(materials, { x, z }) {
    this.center = new THREE.Vector3(x, MIRROR_Y, z);
    this.hw = 0.8; // half-width  (oval panel)
    this.hh = 1.4; // half-height
    this.yaw = 0;
    this.targetYaw = 0;
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    // Unit circle SCALED into a tall oval (scaling transform).
    const glassMat = new THREE.MeshPhongMaterial({ color: 0xcfe8ff, specular: 0xffffff, shininess: 250, emissive: 0x16222c });
    const face = new THREE.Mesh(new THREE.CircleGeometry(1, 40), glassMat);
    face.scale.set(this.hw, this.hh, 1);
    face.position.set(0, MIRROR_Y, 0.04);
    const backGeo = new THREE.CylinderGeometry(1, 1, 0.06, 40);
    backGeo.rotateX(Math.PI / 2);
    const back = materials.mesh(backGeo, 'iron');
    back.scale.set(this.hw + 0.03, this.hh + 0.03, 1);
    back.position.set(0, MIRROR_Y, 0);
    const frame = materials.mesh(new THREE.TorusGeometry(1, 0.04, 8, 40), 'brass');
    frame.scale.set(this.hw + 0.03, this.hh + 0.03, 1);
    frame.position.set(0, MIRROR_Y, 0.03);
    const base = materials.mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.12, 20), 'iron');
    base.position.y = 0.06;
    const stem = materials.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 10), 'brass');
    stem.position.y = 0.25;
    this.group.add(back, face, frame, base, stem);
    this.group.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true;
    });
    this.face = face;
    this.mesh = face;
  }

  rotateStep(dir) {
    this.targetYaw += dir * STEP;
  }

  update(dt) {
    this.yaw += (this.targetYaw - this.yaw) * (1 - Math.exp(-8 * dt));
    this.group.rotation.y = this.yaw;
  }
}

export class Room4 extends BaseRoom {
  constructor(game) {
    super(game, { index: 3, name: 'Room 4 — The Mirror Gallery', subtitle: 'Reflection · Bend the light', z0: -64.2, length: 18, width: 12, height: 6 });
    const M = this.materials;
    this.buildShell({ farDoor: { x: 0, width: 2.2, height: 3.4 } });
    this.spawn = { x: 0, z: -65.8, yaw: 0 };

    // Near wall with a 2.4 m opening where the vestibule of Room 3 arrives.
    const nz = this.z0 + WALL_T / 2;
    this.box(4.8, 6, WALL_T, 'stone', -3.6, 3, nz, { collide: true, tile: 2.5 });
    this.box(4.8, 6, WALL_T, 'stone', 3.6, 3, nz, { collide: true, tile: 2.5 });
    this.box(2.4, 2.6, WALL_T, 'stone', 0, 4.7, nz, { tile: 2.5 });

    // Half-wall that hides the crystal from the entrance (west half only).
    this.box(5.2, 6, 0.7, 'stone', -3.4, 3, -74.0, { collide: true, tile: 2.5 });

    // --- Mirrors ---
    this.mirrors = [new Mirror(M, { x: -4.8, z: -70.0 }), new Mirror(M, { x: 4.8, z: -70.0 })];
    for (const m of this.mirrors) {
      this.group.add(m.group);
      this.raycastTargets.push(m.face); // lets T (aim at crosshair) target a mirror
      this.collisions.addCircle(m.center.x, m.center.z, 0.5, { tag: 'mirror' });
      this.addInteractable({
        position: new THREE.Vector3(m.center.x, 1.3, m.center.z),
        radius: 2.6,
        mirror: m,
        label: () => (this.solved ? null : 'Hold E: turn clockwise · Hold Q: turn back'),
        action: () => {},
      });
    }

    // --- Crystal receptor on the far wall ---
    const rg = new THREE.Group();
    rg.position.set(RECEPTOR.x, 0, this.farWallZ + 0.05);
    const plate = M.mesh(new THREE.BoxGeometry(1.1, 3.2, 0.1), 'brass');
    plate.position.set(0, 1.6, 0);
    this.crystalMat = new THREE.MeshPhongMaterial({ color: 0x66f0ff, emissive: 0x001018, specular: 0xffffff, shininess: 120, flatShading: true });
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), this.crystalMat);
    this.crystal.scale.set(1, 1.9, 1); // scaled octahedron → tall crystal
    this.crystal.position.set(0, 1.55, 0.3);
    this.crystal.castShadow = true;
    rg.add(plate, this.crystal);
    this.group.add(rg);
    this.charge = 0;

    // --- Exit door + vestibule (moonlit exit = victory) ---
    this.door = new Door(M, this.collisions, { x: 0, z: this.farWallZ - WALL_T / 2, width: 2.2, height: 3.4, swing: 1, label: 'Final exit' });
    this.group.add(this.door.group);
    this.door.group.traverse((o) => o.isMesh && this.raycastTargets.push(o));
    this._buildVestibule();
    this.victoryTriggered = false;

    // --- Beam visuals (pool of stretched cylinders, additive) ---
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xffe4bc, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    const unit = new THREE.CylinderGeometry(0.03, 0.03, 1, 8);
    unit.translate(0, 0.5, 0);
    this.beams = [];
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(unit, this.beamMat);
      b.visible = false;
      b.frustumCulled = false;
      b.raycast = () => {};
      this.group.add(b);
      this.beams.push(b);
    }

    // --- Text, hints, battery, decoration ---
    const plaque = makePlaque(M, ['THE MIRRORS', 'Bounce the light twice', 'E / Q turn a mirror', 'Aim the lamp: T'], 1.1, 0.7);
    plaque.position.set(-2.4, 0, -66.6);
    plaque.rotation.y = 0.2;
    this.group.add(plaque);
    plaque.traverse((o) => o.isMesh && this.raycastTargets.push(o));
    this.collisions.addCircle(-2.4, -66.6, 0.2);
    this.addSymbol(new HiddenSymbol(game.shadows, { key: 2, draw: Glyphs.text(['TWO MIRRORS,', 'ONE CRYSTAL'], { font: 60 }), position: new THREE.Vector3(-5.97, 2.4, -67.5), normal: new THREE.Vector3(1, 0, 0), size: 1.8 }));
    this.cell = new BatteryCell(M, { position: new THREE.Vector3(5.2, 0, -66.4), amount: 25 });
    this.group.add(this.cell.group);
    this.collisions.addBoxCentered(5.2, -66.4, 0.5, 0.5);
    this.addInteractable({
      position: new THREE.Vector3(5.2, 1.1, -66.4),
      radius: 2.2,
      label: () => (!this.cell.taken ? `Take battery cell (+${this.cell.amount}%)` : null),
      action: () => game.collectBattery(this.cell),
    });
    this.bust(-5.2, -78.5, 0.6);
    this.bust(5.3, -80.0, -0.6);
    this.painting(5.98, 2.6, -76.0, 1.8, 1.2, -Math.PI / 2);
    this.dust();

    this.bounces = 0;
    this._ray = new THREE.Raycaster();
  }

  _buildVestibule() {
    const zA = this.farWallZ - WALL_T;
    const L = 4;
    const M = this.materials;
    const fl = M.mesh(worldPlane(2.4, L, 3), 'wood');
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0, zA - L / 2);
    this.group.add(fl);
    this.box(0.3, 3.6, L, 'stone', -1.35, 1.8, zA - L / 2, { collide: true });
    this.box(0.3, 3.6, L, 'stone', 1.35, 1.8, zA - L / 2, { collide: true });
    this.box(2.4, 0.3, L, 'stone', 0, 3.55, zA - L / 2);
    const night = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), new THREE.MeshBasicMaterial({ color: 0x9fc4ff }));
    night.position.set(0, 1.8, zA - L + 0.01);
    this.group.add(night);
    this.collisions.addBoxCentered(0, zA - L - 0.1, 2.6, 0.2);
    this.moon = new THREE.PointLight(0xa8c8ff, 6, 7, 2);
    this.moon.position.set(0, 2.4, zA - L + 0.6);
    this.group.add(this.moon);
    this.exitZ = zA - 0.6;
  }

  /** Distance to the first wall/pillar along a ray (floor and ceiling included). */
  _blockT(o, d, far) {
    this._ray.set(o, d);
    this._ray.near = 0.02;
    this._ray.far = far;
    const hits = this._ray.intersectObjects(this.occluders, true);
    let t = hits.length ? hits[0].distance : Infinity;
    if (d.y < -1e-4) t = Math.min(t, -o.y / d.y);
    if (d.y > 1e-4) t = Math.min(t, (this.height - o.y) / d.y);
    return t;
  }

  /** Trace every lit lamp; keep the trace with the most bounces. */
  _bestTrace() {
    let best = null;
    const origin = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (const l of this.game.lampCtl.availableLamps()) {
      if (!l.on || l.powerFactor < 0.05) continue;
      l.spot.getWorldPosition(origin);
      l.getDirection(dir);
      const r = traceBeam(origin, dir, this.mirrors, (o, d, far) => this._blockT(o, d, far));
      r.lamp = l;
      if (!best || r.mirrorsHit.length > best.mirrorsHit.length) best = r;
    }
    return best;
  }

  onEnter() {
    // Lamp 2 belongs to Room 3's island: park it.
    const g = this.game;
    g.lamp2.on = false;
    g.lamp2.available = false;
    if (g.lampCtl.selected === g.lamp2) g.lampCtl.select(g.lamp1);
    g.ui.toast('Two mirrors, one crystal. Aim the lamp at a mirror (T), turn it with E / Q.', 6);
  }

  update(dt) {
    super.update(dt);
    this.door.update(dt);
    this.cell.update(dt);
    for (const m of this.mirrors) m.update(dt);
    this.crystal.rotation.y += dt * 0.8;

    const g = this.game;
    const active = g.currentRoom === this && g.state === 'playing';

    // Hold E / Q while looking at a mirror to turn it slowly.
    if (active && !this.solved) {
      const turn = (g.input.isDown('KeyE') ? 1 : 0) - (g.input.isDown('KeyQ') ? 1 : 0);
      if (turn) {
        const hit = g.findInteractable();
        if (hit && hit.it.mirror) hit.it.mirror.targetYaw += turn * TURN_SPEED * dt;
      }
    }

    // Beam tracing (only while the player is in this room).
    let trace = null;
    if (g.currentRoom === this && !this.solved) trace = this._bestTrace();
    let reaches = false;
    this.bounces = trace ? trace.mirrorsHit.length : 0;
    if (trace && trace.mirrorsHit.length >= 2) {
      const c = new THREE.Vector3(RECEPTOR.x, 0, RECEPTOR.z);
      for (let i = 1; i < trace.points.length; i++) {
        if (segmentHitsColumn(trace.points[i - 1], trace.points[i], c, 0.8, 0.1, 2.9)) reaches = true;
      }
    }
    this._drawBeam(trace && trace.mirrorsHit.length > 0 ? trace : null);

    if (!this.solved) {
      this.charge = Math.max(0, Math.min(1, this.charge + (reaches ? dt / 1.2 : -dt / 2)));
      if (this.charge >= 1) {
        this.solved = true;
        this.door.open();
        g.audio.play('success');
        g.audio.play('door');
        g.onPuzzleSolved(this);
      }
    }
    const e = this.charge;
    this.crystalMat.emissive.setRGB(0.05 + 0.3 * e, 0.1 + 0.9 * e, 0.12 + 1.0 * e);

    const pp = g.player.position;
    if (this.door.isOpen && !this.victoryTriggered && pp.z < this.exitZ) {
      this.victoryTriggered = true;
      g.victory();
    }
  }

  _drawBeam(trace) {
    const up = new THREE.Vector3(0, 1, 0);
    const d = new THREE.Vector3();
    this.beams.forEach((b, i) => {
      if (!trace || i >= trace.points.length - 1) {
        b.visible = false;
        return;
      }
      const a = trace.points[i];
      const c = trace.points[i + 1];
      d.subVectors(c, a);
      const len = d.length();
      if (len < 0.05) {
        b.visible = false;
        return;
      }
      b.visible = true;
      b.position.copy(a);
      b.quaternion.setFromUnitVectors(up, d.divideScalar(len));
      b.scale.set(1, len, 1);
    });
    if (trace) this.beamMat.color.copy(trace.lamp.spot.color);
  }

  respawnPoint() {
    return this.spawn;
  }

    puzzleStatus() {
        if (this.solved) return 'Solved ✓ — the exit is open';
        const pct = Math.round(this.charge * 100);
        const ang = (m) => Math.round((((m.targetYaw * 180) / Math.PI) % 360 + 360) % 360);
        return `Bounces ${this.bounces}/2 · Crystal ${pct}% · Mirrors W ${ang(this.mirrors[0])}° E ${ang(this.mirrors[1])}°`;
  }

  hint(level) {
    const hints = [
      'The crystal is behind the half-wall. Light cannot reach it directly — you must bounce the beam off BOTH mirrors.',
       'Turn on the lamp and aim it at the west mirror with T. Hold E or Q next to a mirror to turn it slowly.',
       'Send the beam from the west mirror straight across to the east mirror, then bend it at the east mirror toward the far wall, left of the exit door.',
       'Reflection: the mirror normal must point halfway between where the light comes from and where it should go. Try the west mirror near 70° and the east mirror near 60° (shown in the HUD).',
    ];
    return hints[Math.min(level, hints.length - 1)];
  }
}