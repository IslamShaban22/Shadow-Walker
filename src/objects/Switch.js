/**
 * Switch.js — interactive switches (owner: Islam Shaaban).
 *
 *  HiddenButton : a wall button sealed flush with the stone. When its puzzle
 *                 condition is met it slides out (revealed) and can be pressed
 *                 with E. Used in Room 1.
 *  Lever        : a console lever that animates down when pulled. Used for the
 *                 Room 2 ring mechanism (pulled at the exact moment).
 */
import * as THREE from 'three';
import { damp } from '../utils/helpers.js';

export class HiddenButton {
  /** normal: direction the button faces (into the room), e.g. (0,0,1). */
  constructor(materials, { position, normal = new THREE.Vector3(0, 0, 1) }) {
    this.position = position.clone();
    this.normal = normal.clone().normalize();
    this.revealed = false;
    this.pressed = false;
    this.extrude = 0; // 0 hidden … 1 out
    this.press = 0;

    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.group.lookAt(position.clone().add(this.normal)); // +Z faces the room

    // Housing ring (always visible, looks like a worn wall ornament).
    const ring = materials.mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 28), 'iron');
    ring.position.z = 0.01;
    this.group.add(ring);

    this.cap = materials.mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 24), 'stone');
    this.cap.rotation.x = Math.PI / 2;
    this.cap.position.z = -0.06;
    this.group.add(this.cap);
    this.materials = materials;

    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xff5530, transparent: true, opacity: 0 });
    this.glow = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 32), this.glowMat);
    this.glow.position.z = 0.02;
    this.group.add(this.glow);

    this.group.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = true;
        o.castShadow = false;
      }
    });
  }

  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    this.materials.apply(this.cap, 'switch');
  }

  doPress() {
    if (!this.revealed || this.pressed) return false;
    this.pressed = true;
    this.materials.apply(this.cap, 'switchLit');
    this.glowMat.color.set(0x40ff70);
    return true;
  }

  update(dt) {
    this.extrude = damp(this.extrude, this.revealed ? 1 : 0, 4, dt);
    this.press = damp(this.press, this.pressed ? 1 : 0, 10, dt);
    this.cap.position.z = -0.06 + this.extrude * 0.12 - this.press * 0.07;
    this.glowMat.opacity = this.revealed ? 0.5 + 0.3 * Math.sin(performance.now() * 0.005) : 0;
  }
}

export class Lever {
  constructor(materials, { position, facingYaw = 0 }) {
    this.position = position.clone();
    this.pulled = 0;
    this.pullTarget = 0;
    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.group.rotation.y = facingYaw;

    // Console pedestal.
    const pedestal = materials.mesh(new THREE.BoxGeometry(0.7, 1.0, 0.5), 'stoneDark');
    pedestal.position.y = 0.5;
    const top = materials.mesh(new THREE.BoxGeometry(0.8, 0.08, 0.6), 'brass');
    top.position.y = 1.04;
    top.rotation.x = -0.25;
    this.group.add(pedestal, top);

    // Lever arm on a pivot.
    this.pivot = new THREE.Object3D();
    this.pivot.position.set(0, 1.1, 0);
    const arm = materials.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), 'iron');
    arm.position.y = 0.22;
    const knob = materials.mesh(new THREE.SphereGeometry(0.06, 12, 8), 'switch');
    knob.position.y = 0.46;
    this.knob = knob;
    this.pivot.add(arm, knob);
    this.pivot.rotation.x = -0.6;
    this.group.add(this.pivot);

    // Status light.
    this.statusMat = new THREE.MeshBasicMaterial({ color: 0xffaa22 });
    const status = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), this.statusMat);
    status.position.set(0.28, 1.12, 0.15);
    this.group.add(status);
    this.materials = materials;

    this.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  /** Animate a pull; success decides whether it stays down. */
  pull(success) {
    this.pullTarget = 1;
    this.success = success;
    this.flashTimer = 0.5;
    if (success) {
      this.statusMat.color.set(0x2aff5a);
      this.materials.apply(this.knob, 'switchLit');
    } else {
      this.statusMat.color.set(0xff2a1a);
    }
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0 && !this.success) {
        this.pullTarget = 0;
        this.statusMat.color.set(0xffaa22);
      }
    }
    this.pulled = damp(this.pulled, this.pullTarget, 12, dt);
    this.pivot.rotation.x = -0.6 + this.pulled * 1.2;
  }
}

/**
 * FloorButton — a pedestal hidden below the floor that rises when revealed,
 * carrying a push button on top (Room 1).
 */
export class FloorButton {
  constructor(materials, { position }) {
    this.position = position.clone();
    this.revealed = false;
    this.pressed = false;
    this.rise = 0;
    this.press = 0;
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.column = new THREE.Group();
    const ped = materials.mesh(new THREE.BoxGeometry(0.42, 1.0, 0.42), 'stoneDark');
    ped.position.y = 0.5;
    const plate = materials.mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), 'brass');
    plate.position.y = 1.03;
    this.cap = materials.mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 24), 'switch');
    this.cap.position.y = 1.09;
    this.column.add(ped, plate, this.cap);
    this.group.add(this.column);
    this.column.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.column.visible = false;
  }

  reveal() {
    this.revealed = true;
    this.column.visible = true;
  }

  doPress() {
    if (!this.revealed || this.pressed) return false;
    this.pressed = true;
    this.materials.apply(this.cap, 'switchLit');
    return true;
  }

  update(dt) {
    this.rise = damp(this.rise, this.revealed ? 1 : 0, 3, dt);
    this.press = damp(this.press, this.pressed ? 1 : 0, 10, dt);
    this.column.position.y = -1.05 * (1 - this.rise);
    this.cap.position.y = 1.09 - this.press * 0.05;
  }
}
