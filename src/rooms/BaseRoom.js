/**
 * BaseRoom.js — shared museum room construction (owner: Islam Shaaban).
 *
 * Every room is an axis-aligned hall along −Z:  x ∈ [−w/2, w/2],
 * z ∈ [z0 − length, z0]. This class builds the shell (floor, ceiling, stone
 * walls with door openings, skirting, decoration) and registers colliders,
 * shadow occluders and raycast targets. Subclasses add their puzzle.
 */
import * as THREE from 'three';
import { worldBox, worldPlane } from '../utils/helpers.js';

export const WALL_T = 0.4;

export class BaseRoom {
  constructor(game, { index, name, subtitle, z0, length, width, height }) {
    this.game = game;
    this.materials = game.materials;
    this.collisions = game.collisions;
    this.index = index;
    this.name = name;
    this.subtitle = subtitle;
    this.z0 = z0;
    this.length = length;
    this.width = width;
    this.height = height;
    this.bounds = { minX: -width / 2, maxX: width / 2, minZ: z0 - length, maxZ: z0 };
    this.group = new THREE.Group();
    this.group.name = `room-${index}`;
    this.occluders = []; // meshes that cast gameplay shadows
    this.raycastTargets = []; // surfaces for crosshair placement / aiming
    this.interactables = [];
    this.symbols = [];
    this.updatables = [];
    this.solved = false;
    this.time = 0;
    this.lampMaxHeight = Math.min(5.5, height - 0.6);
  }

  get lampRegion() {
    return { ...this.bounds, maxHeight: this.lampMaxHeight };
  }

  contains(x, z, margin = 0) {
    const b = this.bounds;
    return x >= b.minX - margin && x <= b.maxX + margin && z >= b.minZ - margin && z <= b.maxZ + margin;
  }

  /** Add a textured box; options control collision / shadows / raycasting. */
  box(w, h, d, matKey, x, y, z, { collide = false, cast = true, receive = true, occluder = true, raycast = true, tile = 2 } = {}) {
    const m = this.materials.mesh(worldBox(w, h, d, tile), matKey);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    this.group.add(m);
    if (occluder && cast) this.occluders.push(m);
    if (raycast) this.raycastTargets.push(m);
    if (collide) this.collisions.addBoxCentered(x, z, w, d, { tag: 'wall' });
    return m;
  }

  /**
   * Build the room shell.
   *  nearWall: build the wall at z0 (only the first room needs it)
   *  farDoor : { x, width, height } opening in the far wall (or null)
   */
  buildShell({ nearWall = false, farDoor = null, floor = true } = {}) {
    const { width: w, height: h, length: L, z0 } = this;
    const zc = z0 - L / 2;
    const zFar = z0 - L;

    if (floor) {
      const fl = this.materials.mesh(worldPlane(w, L, 3), 'wood');
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(0, 0, zc);
      fl.receiveShadow = true;
      this.group.add(fl);
      this.raycastTargets.push(fl);
      this.floorMesh = fl;
    }
    const ceil = this.materials.mesh(worldPlane(w + 2 * WALL_T, L, 4), 'ceiling');
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, h, zc);
    ceil.receiveShadow = true;
    this.group.add(ceil);
    this.raycastTargets.push(ceil);

    // Side walls.
    this.box(WALL_T, h, L + 2 * WALL_T, 'stone', -w / 2 - WALL_T / 2, h / 2, zc, { collide: true, tile: 2.5 });
    this.box(WALL_T, h, L + 2 * WALL_T, 'stone', w / 2 + WALL_T / 2, h / 2, zc, { collide: true, tile: 2.5 });
    if (nearWall) this.box(w, h, WALL_T, 'stone', 0, h / 2, z0 + WALL_T / 2, { collide: true, tile: 2.5 });

    // Far wall with an optional door opening.
    const zw = zFar - WALL_T / 2;
    if (farDoor) {
      const dl = farDoor.x - farDoor.width / 2;
      const dr = farDoor.x + farDoor.width / 2;
      const leftW = dl + w / 2;
      const rightW = w / 2 - dr;
      if (leftW > 0.01) this.box(leftW, h, WALL_T, 'stone', -w / 2 + leftW / 2, h / 2, zw, { collide: true, tile: 2.5 });
      if (rightW > 0.01) this.box(rightW, h, WALL_T, 'stone', dr + rightW / 2, h / 2, zw, { collide: true, tile: 2.5 });
      const lintelH = h - farDoor.height;
      this.box(farDoor.width, lintelH, WALL_T, 'stone', farDoor.x, farDoor.height + lintelH / 2, zw, { tile: 2.5 });
    } else {
      this.box(w, h, WALL_T, 'stone', 0, h / 2, zw, { collide: true, tile: 2.5 });
    }
    this.farWallZ = zFar;

    // Skirting boards and cornice (dark stone trims).
    for (const sx of [-1, 1]) {
      this.box(0.06, 0.25, L, 'stoneDark', sx * (w / 2 - 0.03), 0.125, zc, { occluder: false, raycast: false, cast: false });
      this.box(0.12, 0.2, L, 'stoneDark', sx * (w / 2 - 0.06), h - 0.1, zc, { occluder: false, raycast: false, cast: false });
    }
  }

  /** Decorative gilded picture frame with a dark (faded) canvas. */
  painting(x, y, z, w, h, facing) {
    const g = new THREE.Group();
    const frame = this.materials.mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.06), 'brass');
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhongMaterial({ color: 0x2a2018, shininess: 5 }));
    canvas.position.z = 0.035;
    // A faint landscape silhouette painted into the canvas colour.
    const hill = new THREE.Mesh(new THREE.CircleGeometry(w * 0.45, 24, 0, Math.PI), new THREE.MeshPhongMaterial({ color: 0x1a140e }));
    hill.position.set(0, -h / 2, 0.036);
    g.add(frame, canvas, hill);
    g.position.set(x, y, z);
    g.rotation.y = facing;
    g.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = true;
        o.castShadow = false;
      }
    });
    this.group.add(g);
    return g;
  }

  /** Plinth with a primitive "bust" sculpture (sphere head + cylinder torso). */
  bust(x, z, rotY = 0) {
    const g = new THREE.Group();
    const plinth = this.materials.mesh(new THREE.BoxGeometry(0.55, 1.1, 0.55), 'stoneDark');
    plinth.position.y = 0.55;
    const torso = this.materials.mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.35, 16), 'pillar');
    torso.position.y = 1.28;
    const head = this.materials.mesh(new THREE.SphereGeometry(0.13, 16, 12), 'pillar');
    head.scale.set(0.85, 1.1, 0.95); // scaling a primitive into a head shape
    head.position.y = 1.6;
    g.add(plinth, torso, head);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        this.occluders.push(o);
      }
    });
    this.group.add(g);
    this.collisions.addBoxCentered(x, z, 0.6, 0.6, { tag: 'decor' });
    this.raycastTargets.push(plinth);
    return g;
  }

  /** Glass display case on a wooden base. */
  displayCase(x, z, w = 1.2, d = 0.7) {
    const base = this.box(w, 0.8, d, 'door', x, 0.4, z, { collide: true });
    const glass = this.materials.mesh(new THREE.BoxGeometry(w - 0.05, 0.6, d - 0.05), 'glass');
    glass.position.set(x, 1.1, z);
    glass.castShadow = false;
    this.group.add(glass);
    // A small relic inside.
    const relic = this.materials.mesh(new THREE.TorusKnotGeometry(0.1, 0.03, 48, 8), 'brass');
    relic.position.set(x, 0.98, z);
    relic.castShadow = true;
    this.group.add(relic);
    this.updatables.push((dt) => (relic.rotation.y += dt * 0.3));
    return base;
  }

  /** Floating dust motes for atmosphere (catch the lamp light). */
  dust(count = 160) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const b = this.bounds;
    for (let i = 0; i < count; i++) {
      pos[i * 3] = b.minX + Math.random() * (b.maxX - b.minX);
      pos[i * 3 + 1] = Math.random() * this.height;
      pos[i * 3 + 2] = b.minZ + Math.random() * (b.maxZ - b.minZ);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xbfae90, size: 0.025, transparent: true, opacity: 0.45, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.raycast = () => {};
    this.group.add(pts);
    this.updatables.push((dt, t) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        a[i * 3 + 1] += Math.sin(t * 0.3 + i) * dt * 0.03;
        a[i * 3] += Math.cos(t * 0.2 + i * 1.7) * dt * 0.02;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }

  addSymbol(sym) {
    this.symbols.push(sym);
    this.group.add(sym.mesh);
    return sym;
  }

  addInteractable(it) {
    this.interactables.push(it);
    return it;
  }

  /** Static floor support (for lamp placement). Subclasses with pits override. */
  isSolidFloor(x, z) {
    return this.contains(x, z, -0.05);
  }

  /** Dynamic support for the player (shadow platforms). */
  groundSupport(x, z) {
    return true;
  }

  // --- Hooks for subclasses ---
  onEnter() {}
  puzzleStatus() {
    return '';
  }
  hint() {
    return '';
  }

  update(dt) {
    this.time += dt;
    for (const u of this.updatables) u(dt, this.time);
  }
}
