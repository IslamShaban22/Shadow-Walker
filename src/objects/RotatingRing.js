/**
 * RotatingRing.js — the Room 2 brass ring that turns continuously about the
 * vertical axis (rotation transform driven by delta time).
 *
 * The torus lies in its local XY plane, so its plane NORMAL is local +Z.
 * Seen from a lamp, the ring's shadow is a full circle only when that normal
 * points straight at the lamp; otherwise it is squashed into an ellipse
 * (circularity = |normal · direction-to-lamp|).
 */
import * as THREE from 'three';

export class RotatingRing {
  constructor(materials, { x, y, z, radius = 1.0, tube = 0.075, period = 16, ceilingY = 6 }) {
    this.center = new THREE.Vector3(x, y, z);
    this.radius = radius;
    this.angularSpeed = (Math.PI * 2) / period; // rad/s
    this.angle = 0.9; // start rotated so the first circle is not immediate
    this.speedFactor = 1;
    this.stopped = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.center);

    this.spinner = new THREE.Group();
    // Unit torus scaled up to the desired radius (scaling transform).
    const torus = materials.mesh(new THREE.TorusGeometry(1, tube / radius, 16, 96), 'metalRing');
    torus.scale.setScalar(radius);
    this.spinner.add(torus);
    // Cross spokes make the rotation readable and add a hub.
    const hub = materials.mesh(new THREE.SphereGeometry(0.07, 16, 12), 'brass');
    this.spinner.add(hub);
    // Decorative runes on the ring (small studs).
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stud = materials.mesh(new THREE.SphereGeometry(0.05, 8, 6), 'brass');
      stud.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      this.spinner.add(stud);
    }
    this.group.add(this.spinner);

    // Suspension: rod from the ceiling to the top of the ring + gearbox.
    const rodLen = ceilingY - (y + radius);
    const rod = materials.mesh(new THREE.CylinderGeometry(0.025, 0.025, rodLen, 8), 'iron');
    rod.position.y = radius + rodLen / 2;
    const gear = materials.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 20), 'iron');
    gear.position.y = ceilingY - y - 0.1;
    this.gear = gear;
    const collar = materials.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), 'brass');
    collar.position.y = radius + 0.05;
    this.spinner.add(collar);
    this.group.add(rod, gear);

    this.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.tag = 'ring';
      }
    });
    this.torus = torus;
    this._n = new THREE.Vector3();
    this._sample = new THREE.Vector3();
    this.update(0);
  }

  update(dt) {
    if (!this.stopped) this.angle += this.angularSpeed * this.speedFactor * dt;
    this.spinner.rotation.y = this.angle; // rotation about world Y
    this.gear.rotation.y = -this.angle * 3;
    this.group.updateMatrixWorld(true);
  }

  /** World-space normal of the ring plane. */
  getNormal(out = new THREE.Vector3()) {
    return out.set(0, 0, 1).applyQuaternion(this.spinner.getWorldQuaternion(new THREE.Quaternion())).normalize();
  }

  /** World-space points around the ring centre-line. */
  samplePoints(n = 16) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * this.radius, Math.sin(a) * this.radius, 0);
      pts.push(this.spinner.localToWorld(p));
    }
    return pts;
  }
}
