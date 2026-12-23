/**
 * Pillar.js — classical column used as the Room 1 shadow caster.
 *
 * Built from primitive geometries. The shaft is a UNIT cylinder that is
 * SCALED to the requested radius / height (scaling transform), with a base
 * and capital translated to the ends.
 */
import * as THREE from 'three';

export class Pillar {
  constructor(materials, { x, z, radius = 0.45, height = 2.2, tag = 'pillar' }) {
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z); // translation
    this.radius = radius;
    this.height = height;

    const shaftGeo = new THREE.CylinderGeometry(1, 1, 1, 32, 1);
    const shaft = materials.mesh(shaftGeo, 'pillar');
    shaft.scale.set(radius, height - 0.36, radius); // scaling
    shaft.position.y = 0.18 + (height - 0.36) / 2;

    // Fluting: thin dark grooves around the shaft.
    const grooveMat = materials.get('stoneDark');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.03, height - 0.5, 0.03), grooveMat);
      g.position.set(Math.cos(a) * radius * 0.99, shaft.position.y, Math.sin(a) * radius * 0.99);
      g.rotation.y = -a; // rotation
      materials.apply(g, 'stoneDark');
      this.group.add(g);
    }

    const base = materials.mesh(new THREE.BoxGeometry(radius * 2.6, 0.18, radius * 2.6), 'pillar');
    base.position.y = 0.09;
    const cap = materials.mesh(new THREE.BoxGeometry(radius * 2.6, 0.18, radius * 2.6), 'pillar');
    cap.position.y = height - 0.09;
    const torusGeo = new THREE.TorusGeometry(radius * 1.05, 0.05, 8, 32);
    const ring1 = materials.mesh(torusGeo, 'pillar');
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = 0.22;
    const ring2 = ring1.clone();
    ring2.position.y = height - 0.22;

    this.group.add(shaft, base, cap, ring1, ring2);
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.tag = tag;
      }
    });
  }
}
