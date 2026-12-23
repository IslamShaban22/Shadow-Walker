/**
 * CameraController.js — first-person perspective camera (owner: Ahmed Elgnainy).
 *
 * Uses the browser Pointer Lock API (the same mechanism as Three.js'
 * PointerLockControls) and keeps an explicit yaw / pitch pair.
 *
 * Graphics pipeline notes:
 *  - PROJECTION matrix: THREE.PerspectiveCamera(fov, aspect, near, far)
 *    builds the perspective frustum matrix (camera.projectionMatrix).
 *  - VIEW matrix: the inverse of the camera's world (model) matrix
 *    (camera.matrixWorldInverse). We compose the camera's orientation from
 *    yaw (rotation about world Y) then pitch (rotation about local X) using
 *    the 'YXZ' Euler order, so the horizon never rolls.
 */
import * as THREE from 'three';
import { clamp } from './utils/helpers.js';

export class CameraController {
  constructor(canvas, input) {
    this.canvas = canvas;
    this.input = input;
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 120);
    this.yaw = 0; // radians, 0 = looking toward -Z
    this.pitch = 0;
    this.sensitivity = 0.0022;
    this.frozen = false; // while dragging the lamp with the right mouse button
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.onLockChange = null;
    this.shake = 0;

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.input.locked = locked;
      if (this.onLockChange) this.onLockChange(locked);
    });
    document.addEventListener('pointerlockerror', () => {
      if (this.onLockChange) this.onLockChange(false, true);
    });
  }

  lock() {
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* some browsers throw if called too soon after unlocking */
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  get isLocked() {
    return this.input.locked;
  }

  setOrientation(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = pitch;
  }

  /** Forward vector on the ground plane (no pitch). */
  getForwardFlat(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  getRightFlat(out = new THREE.Vector3()) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** Full 3D look direction. */
  getLookDir(out = new THREE.Vector3()) {
    return this.camera.getWorldDirection(out);
  }

  update(dt, eyePosition) {
    if (!this.frozen) {
      this.yaw -= this.input.mouseDX * this.sensitivity;
      this.pitch -= this.input.mouseDY * this.sensitivity;
      this.pitch = clamp(this.pitch, -1.45, 1.45);
    }
    this.euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this.euler);
    this.camera.position.copy(eyePosition);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.08;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.08;
    }
    // Rebuild model matrix → view matrix (matrixWorldInverse) for this frame.
    this.camera.updateMatrixWorld(true);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix(); // rebuild the perspective projection matrix
  }
}
