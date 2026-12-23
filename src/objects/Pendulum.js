/**
 * Pendulum.js — a swinging pendulum whose heavy horizontal plate casts the
 * moving shadow platforms of Room 3.
 *
 * Motion patterns (all driven by an absolute clock so they stay deterministic):
 *   'planar'  : θ(t) = A·sin(ωt + φ) about a horizontal axis (X-swing, Z-swing
 *               or diagonal depending on `swingDir`)
 *   'conical' : the bob circles around the vertical — a conical pendulum
 * ω = sqrt(g / L) · speed — the real small-angle pendulum frequency, so longer
 * pendulums swing more slowly.
 */
import * as THREE from 'three';

const G = 9.81;

export class Pendulum {
  constructor(materials, { pivot, length, amplitude = 0.3, phase = 0, mode = 'planar', swingDir = [1, 0], speed = 1, bob = 'disc', bobSize = 0.8 }) {
    this.pivot = new THREE.Vector3(...pivot);
    this.length = length;
    this.amplitude = amplitude;
    this.phase = phase;
    this.mode = mode;
    this.omega = Math.sqrt(G / length) * speed;
    const sd = new THREE.Vector2(swingDir[0], swingDir[1]).normalize();
    this.swingDir = sd;
    // A swing toward direction d (on the floor) is a rotation about the horizontal axis ⟂ d.
    this.axis = new THREE.Vector3(-sd.y, 0, sd.x).normalize();

    this.group = new THREE.Group();
    this.group.position.copy(this.pivot); // translation to pivot
    this.arm = new THREE.Group(); // rotated every frame
    this.group.add(this.arm);

    // Rod: unit cylinder scaled to the pendulum length (scaling).
    const rodGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 8);
    rodGeo.translate(0, -0.5, 0);
    const rod = materials.mesh(rodGeo, 'iron');
    rod.scale.set(1, length, 1);
    this.arm.add(rod);

    // Bob: heavy horizontal plate (unit primitive scaled).
    let bobMesh;
    if (bob === 'plate') {
      bobMesh = materials.mesh(new THREE.BoxGeometry(1, 1, 1), 'metalPendulum');
      bobMesh.scale.set(bobSize * 1.8, 0.1, bobSize * 1.8);
    } else {
      bobMesh = materials.mesh(new THREE.CylinderGeometry(1, 1, 1, 40), 'metalPendulum');
      bobMesh.scale.set(bobSize, 0.1, bobSize);
    }
    bobMesh.position.y = -length;
    const boss = materials.mesh(new THREE.SphereGeometry(0.12, 12, 8), 'brass');
    boss.position.y = -length + 0.08;
    this.arm.add(bobMesh, boss);

    // Ceiling bracket (static).
    const bracket = materials.mesh(new THREE.BoxGeometry(0.5, 0.15, 0.3), 'iron');
    bracket.position.y = 0.05;
    this.group.add(bracket);

    this.bob = bobMesh;
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.tag = 'pendulum';
      }
    });
    this._q = new THREE.Quaternion();
    this._down = new THREE.Vector3(0, -1, 0);
    this._d = new THREE.Vector3();
    this.setTime(0);
  }

  /** Pose the pendulum for absolute time t (seconds). */
  setTime(t) {
    const w = this.omega * t + this.phase;
    if (this.mode === 'conical') {
      const a = this.amplitude;
      this._d.set(Math.sin(a) * Math.cos(w), -Math.cos(a), Math.sin(a) * Math.sin(w));
      this._q.setFromUnitVectors(this._down, this._d);
      this.arm.quaternion.copy(this._q);
    } else {
      const theta = this.amplitude * Math.sin(w);
      this.arm.quaternion.setFromAxisAngle(this.axis, theta); // rotation
    }
    this.group.updateMatrixWorld(true);
  }

  getBobWorldPosition(out = new THREE.Vector3()) {
    return this.bob.getWorldPosition(out);
  }
}
