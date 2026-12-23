/**
 * Room3.js — THE PENDULUM CROSSING (hard).
 *
 * Two chasms split the hall. Their "phantom floor" is solid ONLY inside a
 * real cast shadow: a point is walkable when at least one lamp beam covers it
 * and every lamp covering it is blocked by a pendulum (ShadowSystem.isShadowPlatform).
 * Lit void and unlit darkness are both bottomless.
 *
 *   Chasm A — lit by Lamp 1 (the player's lamp, placed on the entry ledge)
 *   Chasm B — lit by Lamp 2 (bolted to the island, controlled remotely: Tab)
 *
 * Pendulum patterns: sideways swing, along-path swing, conical circle and a
 * diagonal swing — each with its own length (period) and phase. The player
 * positions/raises/aims both lamps so the moving shadows form a chain of
 * platforms, then times the crossing. The exit is sealed by a sigil that is
 * only revealed by RED light.
 */
import * as THREE from 'three';
import { BaseRoom, WALL_T } from './BaseRoom.js';
import { Pendulum } from '../objects/Pendulum.js';
import { Door } from '../objects/Door.js';
import { HiddenSymbol, Glyphs } from '../objects/HiddenSymbol.js';
import { BatteryCell } from '../objects/BatteryCell.js';
import { makePlaque } from './Room1.js';
import { worldPlane } from '../utils/helpers.js';
import { ROOM_COUNT } from '../config.js';

// Zone layout along Z (world coordinates).
export const R3 = {
  z0: -32.8,
  entry: [-37.3, -32.8],
  pitA: [-43.3, -37.3],
  island: [-47.3, -43.3],
  pitB: [-53.3, -47.3],
  exit: [-59.8, -53.3],
};
const inZ = (z, r) => z >= r[0] && z <= r[1];

export const PENDULUM_CONFIG = [
  // Chasm A
  { pivot: [0, 8.7, -37.3], length: 5.7, amplitude: 0.17, phase: 0.0, mode: 'planar', swingDir: [1, 0], speed: 0.8, bob: 'disc', bobSize: 0.62 },
  { pivot: [0, 8.7, -38.9], length: 5.6, amplitude: 0.1, phase: 1.6, mode: 'planar', swingDir: [0, 1], speed: 0.9, bob: 'plate', bobSize: 0.4 },
  // Chasm B
  { pivot: [0, 8.7, -47.4], length: 5.7, amplitude: 0.11, phase: 0.5, mode: 'conical', speed: 0.7, bob: 'disc', bobSize: 0.76 },
  { pivot: [0, 8.7, -49.1], length: 5.5, amplitude: 0.12, phase: 2.4, mode: 'planar', swingDir: [0.5, 1], speed: 0.85, bob: 'plate', bobSize: 0.47 },
];

export class Room3 extends BaseRoom {
  constructor(game) {
    super(game, { index: 2, name: 'Room 3 — The Pendulum Crossing', subtitle: 'Two lamps · Walk only on shadow', z0: R3.z0, length: 27, width: 10, height: 9 });
    const M = this.materials;
    this.buildShell({ farDoor: { x: 0, width: 2.2, height: 3.4 }, floor: false });
    this.spawn = { x: 0, z: -34.0, yaw: 0 };
    this.lampMaxHeight = 6.0;
    const w = this.width;

    // --- Solid floors: entry ledge, island, exit ledge ---
    for (const zr of [R3.entry, R3.island, R3.exit]) {
      const len = zr[1] - zr[0];
      const fl = M.mesh(worldPlane(w, len, 3), 'wood');
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(0, 0, (zr[0] + zr[1]) / 2);
      fl.receiveShadow = true;
      this.group.add(fl);
      this.raycastTargets.push(fl);
      // Stone lip with a faint warning glow along each chasm edge.
      for (const ez of zr) {
        if (ez === R3.entry[1] || ez === R3.exit[0]) continue;
        this.box(w, 0.6, 0.25, 'stoneDark', 0, -0.3, ez, { cast: false, occluder: false });
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.05), new THREE.MeshBasicMaterial({ color: 0x3fb8d0 }));
        glow.rotation.x = -Math.PI / 2;
        glow.position.set(0, 0.006, ez + (ez === zr[0] ? 0.03 : -0.03));
        this.group.add(glow);
      }
    }

    // --- Phantom floors over both chasms ---
    this.phantomMat = game.shadows.createPhantomFloorMaterial();
    for (const zr of [R3.pitA, R3.pitB]) {
      const len = zr[1] - zr[0];
      const pf = new THREE.Mesh(new THREE.PlaneGeometry(w, len, 1, 1), this.phantomMat);
      pf.rotation.x = -Math.PI / 2;
      pf.position.set(0, 0, (zr[0] + zr[1]) / 2);
      pf.receiveShadow = true;
      pf.castShadow = false;
      pf.userData.tag = 'phantom';
      this.group.add(pf);
      this.raycastTargets.push(pf);
      // Abyss walls give the chasm visual depth below the ledges.
      for (const ez of zr) this.box(w, 8, 0.1, 'stoneDark', 0, -4.05, ez, { cast: false, occluder: false, raycast: false });
    }

    // --- Pendulums ---
    this.pendulums = PENDULUM_CONFIG.map((cfg) => {
      const p = new Pendulum(M, cfg);
      this.group.add(p.group);
      return p;
    });
    this.pendulumOccluders = [];
    for (const p of this.pendulums) p.group.traverse((o) => o.isMesh && this.pendulumOccluders.push(o));
    this.occluders.push(...this.pendulumOccluders);

    // --- Final exit: sealed door + red sigil + moonlit vestibule ---
    this.door = new Door(M, this.collisions, { x: 0, z: this.farWallZ - WALL_T / 2, width: 2.2, height: 3.4, swing: 1, label: 'Final exit' });
    this.group.add(this.door.group);
    this.door.group.traverse((o) => o.isMesh && this.raycastTargets.push(o));
    this.sigil = this.addSymbol(new HiddenSymbol(game.shadows, { key: 1, draw: Glyphs.sigil(), position: new THREE.Vector3(0, 1.75, this.farWallZ + 0.02), normal: new THREE.Vector3(0, 0, 1), size: 1.3 }));
    this.sigilReveal = 0;
    this._buildVestibule();

    // --- Plaques, hints, battery ---
    const plaque = makePlaque(M, ['THE CROSSING', 'Walk only on shadow', 'Two lights cancel shadows', 'Tab: switch · Space: jump']);
    plaque.position.set(-3.6, 0, -34.0);
    plaque.rotation.y = 0.5;
    this.group.add(plaque);
    this.collisions.addCircle(-3.6, -34.0, 0.2);
    const plaque2 = makePlaque(M, ['THE SEAL', 'Opens to red light'], 0.9, 0.5);
    plaque2.position.set(3.4, 0, -55.0);
    plaque2.rotation.y = -0.5;
    this.group.add(plaque2);
    this.collisions.addCircle(3.4, -55.0, 0.2);
    this.addSymbol(new HiddenSymbol(game.shadows, { key: 2, draw: Glyphs.text(['LIGHT FROM', 'HIGH ABOVE'], { font: 66, arrow: 'down' }), position: new THREE.Vector3(-4.97, 3.0, -36.2), normal: new THREE.Vector3(1, 0, 0), size: 1.6 }));
    this.cell = new BatteryCell(M, { position: new THREE.Vector3(4.3, 0, -34.0), amount: 20 });
    this.group.add(this.cell.group);
    this.collisions.addBoxCentered(4.3, -34.0, 0.5, 0.5);
    this.painting(-4.98, 3.2, -56.5, 1.6, 1.1, Math.PI / 2);
    this.painting(4.98, 3.2, -45.3, 1.4, 1.0, -Math.PI / 2);
    this.dust(220);

    this.lastSafe = { x: 0, z: -35.6 };
    this.falls = 0;
    this.victoryTriggered = false;

    this.addInteractable({
      position: new THREE.Vector3(0, 1.6, this.farWallZ + 0.3),
      radius: 2.6,
      label: () => {
        if (this.door.targetOpen) return null;
        return this.sigilReveal > 0.3 ? 'Break the seal' : 'Sealed — a hidden sigil waits for the right light';
      },
      action: () => {
        if (this.sigilReveal > 0.3 && !this.door.targetOpen) {
          this.solved = true;
          this.door.open();
          game.audio.play('success');
          game.audio.play('door');
          game.onPuzzleSolved(this);
        } else game.audio.play('deny');
      },
    });
    this.addInteractable({
      position: new THREE.Vector3(4.3, 1.1, -34.0),
      radius: 2.2,
      label: () => (!this.cell.taken ? `Take battery cell (+${this.cell.amount}%)` : null),
      action: () => game.collectBattery(this.cell),
    });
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
    // "Outside": glowing moonlit night beyond an open arch.
        this.exitZ = zA - 0.6;
    if (ROOM_COUNT > 3) return; // the vestibule continues into Room 4
    const night = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), new THREE.MeshBasicMaterial({ color: 0x9fc4ff }));
    night.position.set(0, 1.8, zA - L + 0.01);
    this.group.add(night);
    this.collisions.addBoxCentered(0, zA - L - 0.1, 2.6, 0.2);
    this.moon = new THREE.PointLight(0xa8c8ff, 6, 7, 2);
    this.moon.position.set(0, 2.4, zA - L + 0.6);
    this.group.add(this.moon);
  }

  isSolidFloor(x, z) {
    if (!this.contains(x, z, -0.05)) return false;
    return inZ(z, R3.entry) || inZ(z, R3.island) || inZ(z, R3.exit);
  }

  inPit(z) {
    return (z > R3.pitA[0] && z < R3.pitA[1]) || (z > R3.pitB[0] && z < R3.pitB[1]);
  }

  /** Player support: solid ledges, or the phantom floor where a shadow falls. */
  groundSupport(x, z) {
    if (!this.inPit(z)) return true;
    return this.isPlatform(x, z);
  }

  isPlatform(x, z) {
    return this.game.shadows.isShadowPlatform(new THREE.Vector3(x, 0.02, z), this.game.lampCtl.availableLamps(), this.pendulumOccluders);
  }

  /** Pose pendulums for an absolute time (used by update and the test solver). */
  setTime(t) {
    this.time = t;
    for (const p of this.pendulums) p.setTime(t);
  }

  onEnter() {
    const lamp2 = this.game.lamp2;
    if (!lamp2.available) {
      lamp2.available = true;
      this.game.ui.toast('A second lamp stands on the island. Press Tab to control it remotely.');
    }
  }

  update(dt) {
    super.update(dt);
    for (const p of this.pendulums) p.setTime(this.time);
    this.door.update(dt);
    this.cell.update(dt);
    const lamps = this.game.lampCtl.availableLamps();
    this.sigilReveal = this.game.shadows.symbolReveal(this.sigil.position, 1, lamps);

    const pp = this.game.player.position;
    if (this.isSolidFloor(pp.x, pp.z)) this.lastSafe = { x: pp.x, z: inZ(pp.z, R3.island) ? -45.3 : inZ(pp.z, R3.exit) ? -54.5 : -35.6 };
    if (ROOM_COUNT === 3 && this.door.isOpen && !this.victoryTriggered && pp.z < this.exitZ) {
      this.victoryTriggered = true;
      this.game.victory();
    }
  }

  respawnPoint() {
    return { x: Math.max(-3, Math.min(3, this.lastSafe.x)), z: this.lastSafe.z };
  }

  puzzleStatus() {
    if (this.door.targetOpen) return 'The seal is broken — go through the door!';
    const pz = this.game.player.position.z;
    if (inZ(pz, R3.exit)) return 'Crossed both chasms ✓ · Reveal the seal with RED light';
    if (inZ(pz, R3.island)) {
      const l1 = this.game.lamp1;
      const floods = [-47.6, -48.8, -50.0, -51.2, -52.4].some((z) => [-2.5, 0, 2.5].some((x) => this.game.shadows.inBeam(new THREE.Vector3(x, 0.02, z), l1)));
      if (l1.on && !l1.held && floods) return "Chasm A crossed ✓ · Lamp 1's beam floods Chasm B — Tab to it and switch it off (L)";
      return 'Chasm A crossed ✓ · Now light Chasm B with Lamp 2';
    }
    return `Cross on shadow (Space = jump) · Falls: ${this.falls}`;
  }

  hint(level) {
    const hints = [
      'Lit void and darkness are bottomless — only a cast SHADOW on the chasm floor is solid. Glowing tiles show where it is safe.',
      'Place your lamp at the chasm edge, raise it high (R) and aim it down (arrow keys / T). Press Tab to select Lamp 2 on the island and do the same for Chasm B (L turns it on).',
      'Ride the moving shadows: wait until one passes your path, step on, follow it, and JUMP (Space) across small gaps to the next. Keep Lamp 1 close to the edge (within ~1.5 m) so the first shadow reaches the ledge.',
      'Two beams on the same spot cancel each other’s shadows. Once on the island, select Lamp 1 (Tab) and switch it off (L) before crossing Chasm B.',
      'At the exit, select any lamp, switch it to RED (C) and aim it (T) at the door to reveal the seal.',
    ];
    return hints[Math.min(level, hints.length - 1)];
  }
}
