/**
 * BatteryCell.js — spare lamp battery displayed on a small plinth.
 * Picking it up (E) recharges the lamp battery. A "hidden" cell is invisible
 * until a red beam reveals it (see Room 1).
 */
import * as THREE from 'three';

export class BatteryCell {
  constructor(materials, { position, amount = 25, hidden = false }) {
    this.position = position.clone();
    this.amount = amount;
    this.hidden = hidden;
    this.taken = false;
    this.revealed = !hidden;

    this.group = new THREE.Group();
    this.group.position.copy(position);
    const plinth = materials.mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), 'stoneDark');
    plinth.position.y = 0.45;
    plinth.castShadow = plinth.receiveShadow = true;
    this.group.add(plinth);

    this.cell = new THREE.Group();
    const body = materials.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 16), 'brass');
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0x55e0ff, transparent: true, opacity: 0.9 });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 16), this.coreMat);
    const cap = materials.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), 'iron');
    cap.position.y = 0.14;
    this.cell.add(body, core, cap);
    this.cell.position.y = 1.08;
    this.group.add(this.cell);
    this.t = Math.random() * 10;
  }

  take() {
    this.taken = true;
    this.cell.visible = false;
  }

  update(dt) {
    this.t += dt;
    this.cell.rotation.y += dt * 1.2;
    this.cell.position.y = 1.08 + Math.sin(this.t * 2) * 0.03;
    this.cell.visible = !this.taken && this.revealed;
    this.coreMat.opacity = 0.6 + 0.3 * Math.sin(this.t * 4);
  }
}
