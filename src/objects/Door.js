/**
 * Door.js — heavy hinged museum door (owner: Islam Shaaban).
 *
 * The leaf rotates about its hinge (rotation transform about a pivot that is
 * translated to the door edge). Opening/closing is eased over `duration`
 * seconds using delta time. While not (almost) fully open the door registers
 * a solid collision box so the player cannot walk through it.
 */
import * as THREE from 'three';
import { easeInOutCubic } from '../utils/helpers.js';

export class Door {
  constructor(materials, collisions, { x, z, width = 2, height = 3.2, swing = -1, label = 'Door' }) {
    this.x = x;
    this.z = z;
    this.width = width;
    this.height = height;
    this.label = label;
    this.openness = 0; // 0 closed … 1 open (eased)
    this.progress = 0; // linear animation progress
    this.targetOpen = false;
    this.duration = 1.6;
    this.locked = true;
    this.onStateChange = null;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);

    // Hinge pivot at the left edge.
    this.hinge = new THREE.Object3D();
    this.hinge.position.set(-width / 2, 0, 0);
    this.group.add(this.hinge);

    const leaf = materials.mesh(new THREE.BoxGeometry(width - 0.04, height - 0.04, 0.12), 'door');
    leaf.position.set(width / 2, height / 2, 0);
    this.hinge.add(leaf);
    // Iron straps and handle.
    for (const y of [0.5, height - 0.5]) {
      const strap = materials.mesh(new THREE.BoxGeometry(width * 0.9, 0.08, 0.14), 'iron');
      strap.position.set(width / 2, y, 0);
      this.hinge.add(strap);
    }
    const handle = materials.mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 16), 'brass');
    handle.position.set(width - 0.25, height * 0.45, 0.09);
    this.hinge.add(handle);
    const handle2 = handle.clone();
    handle2.position.z = -0.09;
    this.hinge.add(handle2);

    // Frame (static).
    const frameMatKey = 'iron';
    const jambL = materials.mesh(new THREE.BoxGeometry(0.14, height + 0.14, 0.5), frameMatKey);
    jambL.position.set(-width / 2 - 0.07, height / 2, 0);
    const jambR = jambL.clone();
    jambR.position.x = width / 2 + 0.07;
    const head = materials.mesh(new THREE.BoxGeometry(width + 0.28, 0.14, 0.5), frameMatKey);
    head.position.set(0, height + 0.07, 0);
    this.group.add(jambL, jambR, head);

    // Lock lamp above the door: red = locked, green = open.
    this.lockMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
    const lockLight = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), this.lockMat);
    lockLight.position.set(0, height + 0.3, 0.2);
    const lockLight2 = lockLight.clone();
    lockLight2.position.z = -0.2;
    this.group.add(lockLight, lockLight2);

    this.group.traverse((o) => {
      if (o.isMesh && o.material !== this.lockMat) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.leaf = leaf;
    this.swing = swing;

    this.collider = collisions.addBoxCentered(x, z, width, 0.3, { enabled: () => this.openness < 0.85, tag: 'door' });
  }

  get isOpen() {
    return this.openness > 0.85;
  }

  open() {
    if (this.targetOpen) return;
    this.locked = false;
    this.targetOpen = true;
    this.lockMat.color.set(0x2aff5a);
    if (this.onStateChange) this.onStateChange('open');
  }

  close(lock = true) {
    if (!this.targetOpen) return;
    this.targetOpen = false;
    if (lock) {
      this.locked = true;
      this.lockMat.color.set(0xff2a1a);
    }
    if (this.onStateChange) this.onStateChange('close');
  }

  update(dt) {
    const dir = this.targetOpen ? 1 : -1;
    this.progress = Math.min(1, Math.max(0, this.progress + (dir * dt) / this.duration));
    this.openness = easeInOutCubic(this.progress);
    this.hinge.rotation.y = this.swing * this.openness * (Math.PI * 0.55);
  }
}
