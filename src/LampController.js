/**
 * LampController.js — lamp carrying, dragging and adjustment (owner: Ahmed Elgnainy).
 *
 * Controls (see GameUI instructions):
 *   Left click on a lamp ........ pick it up (carry it)
 *   Left click while carrying ... place it on the floor point under the crosshair
 *   Left click on floor ......... slide the selected (placed) lamp to that point
 *   Right mouse drag ............ drag the selected placed lamp across the floor
 *   G ........................... pick up / drop the selected lamp
 *   R / F  or mouse wheel ....... raise / lower the lamp
 *   Arrow keys .................. rotate the beam (yaw) / tilt it (pitch)
 *   T ........................... aim the selected lamp at the crosshair point
 *   C ........................... cycle light colour (white / red / cyan)
 *   L ........................... switch the selected lamp on / off
 *   Tab ......................... select the next lamp (Room 3 has two)
 *   V ........................... show / hide the beam cone guide
 *
 * Every deliberate repositioning or adjustment counts as one "move" for the
 * scoring system (rapid repeats of the same adjustment are merged).
 */
import * as THREE from 'three';
import { clamp } from './utils/helpers.js';

const HOLD_FORWARD = 0.62;
const HOLD_RIGHT = 0.5;
const REACH_PICKUP = 3.2;
const REACH_PLACE = 6.0;
const REACH_REMOTE = 16;

export class LampController {
  constructor(game) {
    this.game = game;
    this.lamps = [];
    this.selectedIndex = 0;
    this.holdHeightOffset = -0.72; // relative to eye height when carried
    this.dragging = false;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 40;
    this._center = new THREE.Vector2(0, 0);
    this._moveTimers = {};
    this.onMove = null; // (kind) => void
    this.onMessage = null; // (text) => void
    this.coneGuide = false;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  add(lamp) {
    this.lamps.push(lamp);
    return lamp;
  }

  get selected() {
    return this.lamps[this.selectedIndex];
  }

  get heldLamp() {
    return this.lamps.find((l) => l.held) || null;
  }

  availableLamps() {
    return this.lamps.filter((l) => l.available);
  }

  select(lamp) {
    const i = this.lamps.indexOf(lamp);
    if (i >= 0) this.selectedIndex = i;
  }

  cycleSelection() {
    const avail = this.availableLamps();
    if (avail.length < 2) {
      this._msg('Only one lamp available here.');
      return;
    }
    let i = this.selectedIndex;
    do {
      i = (i + 1) % this.lamps.length;
    } while (!this.lamps[i].available);
    this.selectedIndex = i;
    this.game.audio.play('select');
    this._msg(`Selected: ${this.selected.name}`);
  }

  /** Count a move, merging repeats of the same kind within `window` seconds. */
  registerMove(kind, window = 0.9) {
    const now = performance.now() / 1000;
    const last = this._moveTimers[kind] || -10;
    this._moveTimers[kind] = now;
    if (now - last > window && this.onMove) this.onMove(kind);
  }

  _msg(t) {
    if (this.onMessage) this.onMessage(t);
  }

  /** Raycast from the screen centre. Returns the first intersection or null. */
  crosshairHit(targets) {
    this.raycaster.setFromCamera(this._center, this.game.cameraCtl.camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      return h;
    }
    return null;
  }

  /** Lamp under the crosshair (within reach), if any. */
  lampUnderCrosshair(reach = REACH_PICKUP) {
    const meshes = [];
    for (const l of this.lamps) if (l.available && !l.held) meshes.push(l.root);
    if (!meshes.length) return null;
    this.raycaster.setFromCamera(this._center, this.game.cameraCtl.camera);
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (!hits.length || hits[0].distance > reach) return null;
    return hits[0].object.userData.lamp || null;
  }

  /** Floor point (y≈0) under the crosshair, using the room geometry. */
  floorUnderCrosshair(maxDist) {
    const hit = this.crosshairHit(this.game.getRaycastTargets());
    if (!hit || hit.distance > maxDist) return null;
    if (hit.point.y > 0.08) return null; // must be the floor
    return hit.point;
  }

  /** Can a lamp stand at (x, z)? Must be inside its region, on solid floor, clear of obstacles. */
  canStandAt(lamp, x, z) {
    const r = lamp.region;
    if (r && (x < r.minX + 0.35 || x > r.maxX - 0.35 || z < r.minZ + 0.35 || z > r.maxZ - 0.35)) return false;
    if (!this.game.isSolidFloor(x, z)) return false;
    if (this.game.collisions.overlaps(x, z, 0.3)) return false;
    return true;
  }

  pickUp(lamp) {
    if (!lamp.canCarry) {
      this._msg(`${lamp.name} is bolted to the floor — control it remotely (click / drag / R F / arrows).`);
      this.game.audio.play('deny');
      return false;
    }
    if (this.heldLamp) return false;
    lamp.held = true;
    this.select(lamp);
    this.registerMove('pickup', 0);
    this.game.audio.play('pickup');
    return true;
  }

  /** Put the carried lamp down at (x, z). */
  place(lamp, x, z) {
    if (!this.canStandAt(lamp, x, z)) {
      this.game.audio.play('deny');
      this._msg("The lamp can't stand there.");
      return false;
    }
    lamp.held = false;
    const eyeH = this.game.player.eyePosition.y;
    lamp.setTarget({ x, z, h: clamp(eyeH + this.holdHeightOffset, lamp.minHeight, Math.min(lamp.maxHeight, lamp.region ? lamp.region.maxHeight : 9)) });
    // Keep the current beam direction.
    this.registerMove('place', 0);
    this.game.audio.play('place');
    return true;
  }

  /** Recall a lamp into the player's hand (used on room transitions). */
  forceHold(lamp) {
    for (const l of this.lamps) l.held = false;
    lamp.held = true;
    this.select(lamp);
    this._updateHeldTarget(lamp);
    lamp.snap();
  }

  _updateHeldTarget(lamp) {
    const cam = this.game.cameraCtl;
    const player = this.game.player;
    cam.getForwardFlat(this._fwd);
    cam.getRightFlat(this._right);
    const eye = player.eyePosition;
    // Pull the lantern back toward the body if it would poke into a wall.
    let f = HOLD_FORWARD;
    let x = 0;
    let z = 0;
    for (let i = 0; i < 6; i++) {
      x = player.position.x + this._fwd.x * f + this._right.x * HOLD_RIGHT * (f / HOLD_FORWARD);
      z = player.position.z + this._fwd.z * f + this._right.z * HOLD_RIGHT * (f / HOLD_FORWARD);
      if (!this.game.collisions.overlaps(x, z, 0.12)) break;
      f *= 0.6;
    }
    const maxH = lamp.region ? lamp.region.maxHeight : 5;
    lamp.setTarget({
      x,
      z,
      h: clamp(eye.y + this.holdHeightOffset, 0.5, maxH),
      yaw: cam.yaw,
      pitch: cam.pitch,
    });
    if (player.falling) lamp.target.h = Math.max(0.5, eye.y + this.holdHeightOffset);
  }

  update(dt, inputEnabled) {
    const input = this.game.input;
    const sel = this.selected;

    if (inputEnabled) {
      if (input.pressed('Tab')) this.cycleSelection();
      if (input.pressed('KeyV')) {
        this.coneGuide = !this.coneGuide;
        this._msg(this.coneGuide ? 'Beam guide ON' : 'Beam guide OFF');
      }
      if (sel && input.pressed('KeyL')) {
        sel.setOn(!sel.on);
        this.game.audio.play(sel.on ? 'lampOn' : 'lampOff');
      }
      if (sel && input.pressed('KeyC')) {
        sel.cycleColor();
        this.game.audio.play('color');
        this.registerMove('color', 0.4);
        this._msg(`${sel.name}: ${sel.color.name} light`);
      }

      // --- Left click: pick up / place / click-to-reposition ---
      if (input.clicked.left) {
        const held = this.heldLamp;
        if (held) {
          const p = this.floorUnderCrosshair(REACH_PLACE);
          if (p) this.place(held, p.x, p.z);
          else {
            this._msg('Aim at the floor nearby to place the lamp.');
            this.game.audio.play('deny');
          }
        } else {
          const lampHit = this.lampUnderCrosshair();
          if (lampHit) {
            if (lampHit.canCarry) this.pickUp(lampHit);
            else {
              this.select(lampHit);
              this._msg(`Selected: ${lampHit.name}`);
              this.game.audio.play('select');
            }
          } else if (sel && sel.available && !sel.held) {
            const p = this.floorUnderCrosshair(REACH_REMOTE);
            if (p) {
              if (this.canStandAt(sel, p.x, p.z)) {
                sel.setTarget({ x: p.x, z: p.z });
                this.registerMove('reposition', 0);
                this.game.audio.play('place');
              } else {
                this._msg(sel.canCarry ? "The lamp can't stand there." : `${sel.name} can only move inside its platform.`);
                this.game.audio.play('deny');
              }
            }
          }
        }
      }

      // --- G: grab / drop ---
      if (input.pressed('KeyG')) {
        const held = this.heldLamp;
        if (held) {
          const fwd = this.game.cameraCtl.getForwardFlat(this._fwd);
          const pp = this.game.player.position;
          this.place(held, pp.x + fwd.x * 0.9, pp.z + fwd.z * 0.9);
        } else {
          const target = this.lampUnderCrosshair(REACH_PICKUP) || (sel && sel.available && sel.canCarry ? sel : null);
          if (target) {
            const d = Math.hypot(target.state.x - this.game.player.position.x, target.state.z - this.game.player.position.z);
            if (d < REACH_PICKUP) this.pickUp(target);
            else this._msg('Walk closer to the lamp to pick it up.');
          }
        }
      }

      // --- Right mouse drag: slide the selected placed lamp ---
      const canDrag = sel && sel.available && !sel.held;
      if (input.buttons.right && canDrag) {
        if (!this.dragging) {
          this.dragging = true;
          this.game.cameraCtl.frozen = true;
          this.game.audio.play('grab');
        }
        const cam = this.game.cameraCtl;
        cam.getForwardFlat(this._fwd);
        cam.getRightFlat(this._right);
        const k = 0.012;
        const nx = sel.target.x + (this._right.x * input.mouseDX - this._fwd.x * input.mouseDY) * k;
        const nz = sel.target.z + (this._right.z * input.mouseDX - this._fwd.z * input.mouseDY) * k;
        if (this.canStandAt(sel, nx, nz)) sel.setTarget({ x: nx, z: nz });
        else if (this.canStandAt(sel, nx, sel.target.z)) sel.setTarget({ x: nx });
        else if (this.canStandAt(sel, sel.target.x, nz)) sel.setTarget({ z: nz });
      } else if (this.dragging) {
        this.dragging = false;
        this.game.cameraCtl.frozen = false;
        this.registerMove('drag', 0);
        this.game.audio.play('place');
      }

      // --- Height: R / F / wheel ---
      const keyAxis = input.axis('KeyF', 'KeyR');
      if ((keyAxis !== 0 || input.wheel !== 0) && sel && sel.available) {
        // Wheel up (negative deltaY) raises the lamp.
        const step = keyAxis * dt * 0.9 - input.wheel * 0.1;
        if (sel.held) {
          this.holdHeightOffset = clamp(this.holdHeightOffset + step * 0.8, -1.15, 0.45);
        } else {
          const maxH = Math.min(sel.maxHeight, sel.region ? sel.region.maxHeight : 9);
          sel.setTarget({ h: clamp(sel.target.h + step, sel.minHeight, maxH) });
        }
        this.registerMove('height');
      }

      // --- Aim: arrow keys (placed lamps) ---
      if (sel && sel.available && !sel.held) {
        const yawAxis = input.axis('ArrowRight', 'ArrowLeft');
        const pitchAxis = input.axis('ArrowDown', 'ArrowUp');
        if (yawAxis || pitchAxis) {
          sel.setTarget({ yaw: sel.target.yaw + yawAxis * dt * 1.3, pitch: sel.target.pitch + pitchAxis * dt * 0.9 });
          this.registerMove('aim');
        }
        if (input.pressed('KeyT')) {
          const hit = this.crosshairHit(this.game.getRaycastTargets());
          if (hit) {
            sel.aimAt(hit.point);
            this.registerMove('aim', 0);
            this.game.audio.play('select');
          }
        }
      } else if (sel && sel.held && (input.pressed('KeyT') || input.pressed('ArrowUp') || input.pressed('ArrowLeft'))) {
        this._msg('A carried lamp points where you look. Place it to aim it precisely.');
      }
    } else if (this.dragging) {
      this.dragging = false;
      this.game.cameraCtl.frozen = false;
    }

    // Held lamp follows the player's hand.
    const held = this.heldLamp;
    if (held) this._updateHeldTarget(held);

    for (const l of this.lamps) {
      l.selected = l === this.selected;
      l.coneVisible = this.coneGuide;
      l.update(dt);
    }
  }
}
