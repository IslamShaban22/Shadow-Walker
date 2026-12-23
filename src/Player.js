/**
 * Player.js — first-person walker (owner: Ahmed Elgnainy).
 *
 * WASD moves relative to the camera yaw, Shift sprints. Velocity is
 * smoothed with frame-rate independent damping so movement feels responsive
 * but not twitchy. Collision is resolved by CollisionSystem every frame.
 *
 * Space jumps (≈0.9 m high, ≈0.7 s in the air). While airborne the player is
 * not standing on anything, so a jump can clear a gap between two shadow
 * platforms in Room 3 — but the landing spot must still be solid.
 *
 * Ground support is asked from a callback (`groundQuery(x, z)`) so rooms can
 * define special floors — Room 3's shadow-platform abyss returns false
 * when the player stands on lit (non-shadow) void.
 */
import * as THREE from 'three';
import { damp } from './utils/helpers.js';

export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.3;

export class Player {
  constructor(input, cameraCtl, collisions) {
    this.input = input;
    this.cameraCtl = cameraCtl;
    this.collisions = collisions;
    this.position = new THREE.Vector3(0, 0, 0); // feet position
    this.velocity = new THREE.Vector3();
    this.walkSpeed = 3.4;
    this.sprintSpeed = 5.6;
    this.bobPhase = 0;
    this.stepAccumulator = 0;
    this.onStep = null; // footstep callback
    this.groundQuery = null; // (x, z) => true if supported
    this.coyoteTime = 0.3; // seconds allowed over void before falling
    this.voidTimer = 0;
    this.falling = false;
    this.fallVelocity = 0;
    this.onFell = null;
    this.frozen = false;
    this.respawning = false; // true during the fall fade-out: no input, no ground checks
    // Jumping (vertical motion while not falling into a chasm).
    this.jumpSpeed = 5.2; // m/s → apex ≈ 0.97 m
    this.gravity = 14;
    this.vy = 0;
    this.grounded = true;
    this.onJump = null;
    this.onLand = null;
    this._eye = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wish = new THREE.Vector3();
  }

  teleport(x, z, yaw = null) {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.falling = false;
    this.respawning = false;
    this.fallVelocity = 0;
    this.voidTimer = 0;
    this.vy = 0;
    this.grounded = true;
    if (yaw !== null) this.cameraCtl.setOrientation(yaw, 0);
  }

  get eyePosition() {
    const bob = Math.sin(this.bobPhase * 2) * 0.035 * Math.min(1, this.velocity.length() / this.walkSpeed);
    return this._eye.set(this.position.x, this.position.y + EYE_HEIGHT + bob, this.position.z);
  }

  update(dt) {
    if (this.respawning) return;
    if (this.falling) {
      this.fallVelocity += 14 * dt;
      this.position.y -= this.fallVelocity * dt;
      if (this.position.y < -6 && this.onFell) {
        const cb = this.onFell;
        this.falling = false;
        this.respawning = true; // cleared by teleport() at the respawn point
        cb();
      }
      return;
    }

    let speed = 0;
    if (!this.frozen) {
      const f = this.input.axis('KeyS', 'KeyW');
      const s = this.input.axis('KeyA', 'KeyD');
      this.cameraCtl.getForwardFlat(this._fwd);
      this.cameraCtl.getRightFlat(this._right);
      this._wish.set(0, 0, 0).addScaledVector(this._fwd, f).addScaledVector(this._right, s);
      if (this._wish.lengthSq() > 0) this._wish.normalize();
      speed = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight') ? this.sprintSpeed : this.walkSpeed;
    } else {
      this._wish.set(0, 0, 0);
    }

    // Jump (Space) — only from the ground.
    if (!this.frozen && this.grounded && this.input.pressed('Space')) {
      this.vy = this.jumpSpeed;
      this.grounded = false;
      if (this.onJump) this.onJump();
    }
    if (!this.grounded) {
      this.vy -= this.gravity * dt;
      this.position.y += this.vy * dt;
      if (this.position.y <= 0) {
        this.position.y = 0;
        this.vy = 0;
        this.grounded = true;
        if (this.onLand) this.onLand();
      }
    }

    // Smooth acceleration / deceleration (slightly less control in the air).
    const accel = this.grounded ? 12 : 5;
    this.velocity.x = damp(this.velocity.x, this._wish.x * speed, accel, dt);
    this.velocity.z = damp(this.velocity.z, this._wish.z * speed, accel, dt);

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.collisions.resolve(this.position, PLAYER_RADIUS);

    // Head bob + footsteps.
    const v = Math.hypot(this.velocity.x, this.velocity.z);
    if (v > 0.3 && this.grounded) {
      this.bobPhase += dt * v * 2.2;
      this.stepAccumulator += v * dt;
      if (this.stepAccumulator > 1.6) {
        this.stepAccumulator = 0;
        if (this.onStep) this.onStep(v > this.walkSpeed + 0.5);
      }
    }

    // Ground support (Room 3 shadow platforms) — only checked when on the ground.
    if (!this.grounded) this.voidTimer = 0;
    else if (this.groundQuery) {
      const supported = this.groundQuery(this.position.x, this.position.z);
      if (supported) this.voidTimer = 0;
      else {
        this.voidTimer += dt;
        if (this.voidTimer > this.coyoteTime) {
          this.falling = true;
          this.fallVelocity = 1;
        }
      }
    }
  }
}
