/**
 * Room2.js — THE ROTATING RING (medium).
 *
 * A brass ring turns slowly about the vertical axis in front of a pale
 * projection screen. Lit by the player's lamp, its shadow on the screen is an
 * ellipse that breathes open and shut; it is a COMPLETE CIRCLE only at the
 * instants when the ring's plane faces the lamp.
 *
 * Solve condition (evaluated at the moment E is pressed on the lever):
 *   - a lamp is on and the ring centre is inside its beam
 *   - the whole ring shadow (16 projected rim points) lands on the screen
 *   - circularity = |ringNormal · dir(lamp → ring)| ≥ threshold
 *     (threshold depends on difficulty; ≈ ±15° of rotation on Normal)
 * Pressing too early or too late fails (and counts as a miss for scoring).
 */
import * as THREE from 'three';
import { BaseRoom } from './BaseRoom.js';
import { RotatingRing } from '../objects/RotatingRing.js';
import { Door } from '../objects/Door.js';
import { Lever } from '../objects/Switch.js';
import { HiddenSymbol, Glyphs } from '../objects/HiddenSymbol.js';
import { BatteryCell } from '../objects/BatteryCell.js';
import { makePlaque } from './Room1.js';

export class Room2 extends BaseRoom {
  constructor(game) {
    super(game, { index: 1, name: 'Room 2 — The Rotating Ring', subtitle: 'Timing · Catch the perfect circle', z0: -16.4, length: 16, width: 12, height: 6 });
    const M = this.materials;
    this.buildShell({ farDoor: { x: 4.5, width: 2, height: 3.2 } });
    this.spawn = { x: 0, z: -17.6, yaw: 0 };

    // --- Projection screen on the far wall ---
    const sz = this.farWallZ; // -32.4
    this.screen = { minX: -3.5, maxX: 3.5, minY: 0.3, maxY: 5.2, z: sz + 0.04 };
    const screen = this.box(7.0, 4.9, 0.06, 'plaster', 0, 2.75, sz + 0.03, { cast: false, tile: 7 });
    screen.userData.tag = 'screen';
    for (const [w, h, x, y] of [[7.3, 0.12, 0, 5.26], [7.3, 0.12, 0, 0.24], [0.12, 5.1, -3.59, 2.75], [0.12, 5.1, 3.59, 2.75]]) {
      this.box(w, h, 0.1, 'brass', x, y, sz + 0.05, { cast: false, occluder: false });
    }

    // --- The ring ---
    this.ring = new RotatingRing(M, { x: 0, y: 2.6, z: -27.4, radius: 1.0, period: 16, ceilingY: 6 });
    this.group.add(this.ring.group);
    this.ring.group.traverse((o) => o.isMesh && this.occluders.push(o));
    this.collisions.addCircle(0, -27.4, 1.1, { tag: 'ring' });

    // --- Lever console ---
    this.lever = new Lever(M, { position: new THREE.Vector3(-3.0, 0, -22.2), facingYaw: Math.PI });
    this.group.add(this.lever.group);
    this.collisions.addBoxCentered(-3.0, -22.2, 0.8, 0.6);
    this.lever.group.traverse((o) => o.isMesh && this.raycastTargets.push(o));

    // --- Exit door ---
    this.door = new Door(M, this.collisions, { x: 4.5, z: this.farWallZ - 0.2, width: 2, height: 3.2, swing: 1, label: 'Exit to Room 3' });
    this.group.add(this.door.group);

    // --- Plaque + coloured hints ---
    const plaque = makePlaque(M, ['THE RING', 'Pull the lever when', 'the shadow is a circle']);
    plaque.position.set(-1.4, 0, -18.6);
    plaque.rotation.y = 0.25;
    this.group.add(plaque);
    this.collisions.addCircle(-1.4, -18.6, 0.2);
    // Cyan: where (and how high) to set the lamp.
    this.addSymbol(new HiddenSymbol(game.shadows, { key: 2, draw: Glyphs.circleMark('2.6 m'), position: new THREE.Vector3(0, 0.012, -21.4), normal: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, -1), size: 1.4 }));
    // Red: the rule, written on the west wall beside the lever.
    this.addSymbol(new HiddenSymbol(game.shadows, { key: 1, draw: Glyphs.text(['LIGHT AT THE', "RING'S HEIGHT.", 'PULL WHEN THE', 'SHADOW IS ROUND.'], { font: 54 }), position: new THREE.Vector3(-5.97, 2.4, -24.0), normal: new THREE.Vector3(1, 0, 0), size: 2.2 }));

    // --- Battery + decoration ---
    this.cell = new BatteryCell(M, { position: new THREE.Vector3(5.0, 0, -19.4), amount: 30 });
    this.group.add(this.cell.group);
    this.collisions.addBoxCentered(5.0, -19.4, 0.5, 0.5);
    this.bust(-5.0, -29.5, 0.6);
    this.bust(5.0, -28.0, -0.6);
    this.displayCase(-4.8, -19.6);
    this.painting(5.98, 2.6, -24.0, 1.8, 1.2, -Math.PI / 2);
    this.dust();

    this.attempts = 0;
    this.misses = 0;
    this.lastResult = null;
    this.threshold = 0.966;

    this.addInteractable({
      position: new THREE.Vector3(-3.0, 1.1, -22.2),
      radius: 2.3,
      label: () => (this.solved ? null : 'Pull the lever (when the shadow is a circle)'),
      action: () => this.pullLever(),
    });
    this.addInteractable({
      position: new THREE.Vector3(5.0, 1.1, -19.4),
      radius: 2.2,
      label: () => (!this.cell.taken ? `Take battery cell (+${this.cell.amount}%)` : null),
      action: () => game.collectBattery(this.cell),
    });
  }

  /** Evaluate the ring shadow for one lamp. */
  evaluate(lamp) {
    const res = { inBeam: false, onScreen: false, circularity: 0 };
    const S = this.game.shadows;
    if (!S.inBeam(this.ring.center, lamp)) return res;
    res.inBeam = true;
    const L = lamp.spot.getWorldPosition(new THREE.Vector3());
    // Project rim points from the lamp onto the screen plane z = screen.z.
    let all = true;
    for (const p of this.ring.samplePoints(16)) {
      const dz = p.z - L.z;
      if (dz > -0.05) {
        all = false;
        break;
      }
      const t = (this.screen.z - L.z) / dz;
      const x = L.x + (p.x - L.x) * t;
      const y = L.y + (p.y - L.y) * t;
      if (t < 1 || x < this.screen.minX || x > this.screen.maxX || y < this.screen.minY || y > this.screen.maxY) {
        all = false;
        break;
      }
    }
    res.onScreen = all;
    const toRing = new THREE.Vector3().subVectors(this.ring.center, L).normalize();
    res.circularity = Math.abs(this.ring.getNormal().dot(toRing));
    return res;
  }

  bestEvaluation() {
    let best = { inBeam: false, onScreen: false, circularity: 0 };
    for (const l of this.game.lampCtl.availableLamps()) {
      const r = this.evaluate(l);
      if (r.onScreen && r.circularity >= best.circularity) best = r;
      else if (!best.onScreen && r.inBeam) best = r;
    }
    return best;
  }

  pullLever() {
    if (this.solved) return;
    this.attempts++;
    const r = this.bestEvaluation();
    const ok = r.inBeam && r.onScreen && r.circularity >= this.threshold;
    this.lever.pull(ok);
    if (ok) {
      this.solved = true;
      this.ring.stopped = true;
      this.door.open();
      this.game.audio.play('success');
      this.game.audio.play('door');
      this.game.onPuzzleSolved(this);
    } else {
      this.misses++;
      this.game.score.registerMiss();
      this.game.audio.play('fail');
      if (!r.inBeam) this.lastResult = 'The ring is not in your lamp beam.';
      else if (!r.onScreen) this.lastResult = "The ring's shadow is not fully on the screen.";
      else this.lastResult = 'Too early or too late — the shadow was not a full circle.';
      this.game.ui.toast(this.lastResult);
    }
  }

  update(dt) {
    super.update(dt);
    this.ring.update(dt);
    this.lever.update(dt);
    this.door.update(dt);
    this.cell.update(dt);
    if (this.solved) {
      const m = this.ring.torus.material;
      if (m.emissive) m.emissive.setRGB(0.25, 0.18, 0.05);
    }
    this._eval = this.bestEvaluation();
  }

  puzzleStatus() {
    if (this.solved) return 'Solved ✓ — the door to Room 3 is open';
    const e = this._eval || {};
    const scr = e.onScreen ? 'on the screen ✓' : e.inBeam ? 'off the screen ✗' : 'not lit ✗';
    return `Ring shadow ${scr} · Attempts: ${this.attempts}`;
  }

  hint(level) {
    const hints = [
      'Light the ring so its shadow falls on the pale screen on the far wall.',
      'Set the lamp at about the ring’s height (≈2.6 m) in front of it — a red beam reveals the rule, cyan marks the spot.',
      'Watch the shadow: it narrows to a line and widens to a circle twice per turn. Pull the lever when it is perfectly round.',
    ];
    return hints[Math.min(level, hints.length - 1)];
  }
}
