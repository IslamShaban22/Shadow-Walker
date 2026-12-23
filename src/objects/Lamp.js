/**
 * Lamp.js — a movable lantern on a telescoping stand.
 *
 * Owns two real-time lights:
 *   - SpotLight : the main beam. Casts the gameplay shadows (shadow map).
 *   - PointLight: a soft omni glow around the lantern (cube shadow map on
 *                 Medium/High quality so it never leaks light through objects).
 *
 * Transform hierarchy (demonstrates model matrices / T·R·S):
 *   root (translate x,0,z)
 *    ├─ base disc
 *    ├─ pole  (unit cylinder SCALED in Y to the current height)
 *    └─ headPivot (translate to height, ROTATE yaw about Y)
 *         └─ tiltPivot (ROTATE pitch about X)
 *              └─ lantern housing + lens
 *
 * Every frame the actual state (x, z, height, yaw, pitch) is damped toward
 * the target state, giving smooth lamp motion and smooth shadow movement.
 */
import * as THREE from 'three';
import { damp, dampAngle, clamp } from '../utils/helpers.js';

export const LAMP_COLORS = [
  { name: 'White', hex: 0xffe4bc, key: 'white' },
  { name: 'Red', hex: 0xff3326, key: 'red' },
  { name: 'Cyan', hex: 0x30d8ff, key: 'cyan' },
];

export const SPOT_ANGLE = 0.62; // half-angle of the beam (radians)
export const SPOT_RANGE = 26;
export const SPOT_PENUMBRA = 0.35;
export const SPOT_DECAY = 1.7;

export class Lamp {
  constructor({ id, name, materials, scene, x = 0, z = 0, height = 2, yaw = 0, pitch = -0.4, colorIndex = 0, on = true, canCarry = true, accent = 0xffc46b }) {
    this.id = id;
    this.name = name;
    this.scene = scene;
    this.canCarry = canCarry;
    this.accent = accent;
    this.available = true;
    this.held = false;
    this.on = on;
    this.colorIndex = colorIndex;
    this.powerFactor = 1;
    this.flicker = 0;
    this.region = null; // { minX, maxX, minZ, maxZ, maxHeight }
    this.minHeight = 0.5;
    this.maxHeight = 5.5;

    // Target (desired) and actual (displayed) state.
    this.target = { x, z, h: height, yaw, pitch };
    this.state = { x, z, h: height, yaw, pitch };
    this.smoothing = 9;

    this.root = new THREE.Group();
    this.root.name = `lamp-${id}`;

    const base = materials.mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.07, 24), 'iron');
    base.position.y = 0.035;
    this.root.add(base);
    this.base = base;

    // Unit-height pole, scaled in Y every frame (scaling transform).
    const poleGeo = new THREE.CylinderGeometry(0.028, 0.034, 1, 10);
    poleGeo.translate(0, 0.5, 0);
    this.pole = materials.mesh(poleGeo, 'brass');
    this.root.add(this.pole);

    this.headPivot = new THREE.Object3D();
    this.tiltPivot = new THREE.Object3D();
    this.headPivot.add(this.tiltPivot);
    this.root.add(this.headPivot);

    // Lantern housing pointing along local -Z.
    // Lantern body: brass with a warm inner glow, so it reads as a lantern
    // (not a black blob) when seen from behind while carried.
    const bodyMat = new THREE.MeshPhongMaterial({ color: 0xb08d57, specular: 0xffe0a0, shininess: 60, emissive: 0x4a3010, side: THREE.DoubleSide });
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.3, 20, 1, true), bodyMat);
    housing.rotation.x = Math.PI / 2;
    this.tiltPivot.add(housing);
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), bodyMat);
    back.position.z = 0.15;
    this.tiltPivot.add(back);
    const yoke = materials.mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 24, Math.PI), 'brass');
    yoke.rotation.z = Math.PI;
    this.headPivot.add(yoke);

    this.lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), this.lensMat);
    lens.rotation.y = Math.PI; // face -Z
    lens.position.z = -0.151;
    this.tiltPivot.add(lens);
    this.lens = lens;

    // Small glowing bulb visible from every angle.
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), this.bulbMat);
    bulb.position.z = -0.06;
    this.tiltPivot.add(bulb);

    // Meshes of the lamp must not occlude their own light.
    this.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.userData.lamp = this;
      }
    });

    // --- Lights ---
    this.spot = new THREE.SpotLight(0xffffff, 140, SPOT_RANGE, SPOT_ANGLE, SPOT_PENUMBRA, SPOT_DECAY);
    this.spot.castShadow = true;
    this.spot.shadow.bias = -0.0004;
    this.spot.shadow.normalBias = 0.02;
    this.spot.shadow.camera.near = 0.15;
    this.spot.shadow.camera.far = SPOT_RANGE;
    this.spotTarget = new THREE.Object3D();
    this.point = new THREE.PointLight(0xffffff, 2.2, 4.5, 2);
    this.point.castShadow = true;
    this.point.shadow.bias = -0.003;
    this.point.shadow.camera.near = 0.2;
    this.point.shadow.camera.far = 4.5;
    this.spot.target = this.spotTarget;

    scene.add(this.root, this.spot, this.spotTarget, this.point);

    // --- Visual indicators (position + direction) ---
    const ringGeo = new THREE.RingGeometry(0.42, 0.5, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.7, depthWrite: false });
    this.groundRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.groundRing.renderOrder = 2;

    const arrowMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85, depthWrite: false });
    this.arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.4, 6), arrowMat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.z = -0.9;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 10), arrowMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -1.65;
    this.arrow.add(shaft, tip);
    this.arrowMat = arrowMat;

    // Translucent beam cone (toggle with V) — length 4 m.
    const coneLen = 4;
    const coneGeo = new THREE.ConeGeometry(Math.tan(SPOT_ANGLE) * coneLen, coneLen, 32, 1, true);
    coneGeo.translate(0, -coneLen / 2, 0);
    coneGeo.rotateX(Math.PI / 2); // tip at origin, opens toward -Z
    this.coneMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });
    this.cone = new THREE.Mesh(coneGeo, this.coneMat);

    for (const m of [this.groundRing, ...this.arrow.children, this.cone]) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.raycast = () => {}; // indicators are not clickable
    }
    scene.add(this.groundRing, this.arrow, this.cone);
    this.indicatorsVisible = true;
    this.coneVisible = false;
    this.selected = false;

    this._dir = new THREE.Vector3();
    this._headPos = new THREE.Vector3();
    this.applyColor();
    this.syncTransforms();
  }

  get color() {
    return LAMP_COLORS[this.colorIndex];
  }

  /** World-space lantern position (where both lights sit). */
  getHeadPosition(out = new THREE.Vector3()) {
    return out.copy(this._headPos);
  }

  /** World-space beam direction (unit vector). */
  getDirection(out = new THREE.Vector3()) {
    return out.copy(this._dir);
  }

  static dirFromAngles(yaw, pitch, out = new THREE.Vector3()) {
    return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  setTarget({ x, z, h, yaw, pitch }) {
    if (x !== undefined) this.target.x = x;
    if (z !== undefined) this.target.z = z;
    if (h !== undefined) this.target.h = clamp(h, this.minHeight, this.maxHeight);
    if (yaw !== undefined) this.target.yaw = yaw;
    if (pitch !== undefined) this.target.pitch = clamp(pitch, -1.5, 1.2);
  }

  /** Jump immediately to the target (no smoothing). */
  snap() {
    Object.assign(this.state, this.target);
    this.syncTransforms();
  }

  /** Aim the lamp so its beam passes through a world point. */
  aimAt(point) {
    const hx = this.target.x;
    const hz = this.target.z;
    const hy = this.target.h;
    const dx = point.x - hx;
    const dy = point.y - hy;
    const dz = point.z - hz;
    const flat = Math.hypot(dx, dz);
    this.setTarget({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, flat) });
  }

  cycleColor() {
    this.colorIndex = (this.colorIndex + 1) % LAMP_COLORS.length;
    this.applyColor();
  }

  applyColor() {
    const c = new THREE.Color(this.color.hex);
    this.spot.color.copy(c);
    this.point.color.copy(c);
    this.lensMat.color.copy(c);
    this.bulbMat.color.copy(c);
    this.coneMat.color.copy(c);
  }

  setOn(on) {
    this.on = on;
  }

  /** Power factor 0..1 from the battery (dims light when low). */
  setPower(f) {
    this.powerFactor = f;
  }

  update(dt) {
    const s = this.state;
    const t = this.target;
    const k = this.held ? 22 : this.smoothing;
    s.x = damp(s.x, t.x, k, dt);
    s.z = damp(s.z, t.z, k, dt);
    s.h = damp(s.h, t.h, k, dt);
    s.yaw = dampAngle(s.yaw, t.yaw, k, dt);
    s.pitch = damp(s.pitch, t.pitch, k, dt);
    this.syncTransforms(dt);
  }

  syncTransforms(dt = 0) {
    const s = this.state;
    // Model matrix composition: T(x,0,z) for the root…
    this.root.position.set(s.x, 0, s.z);
    // …S(1,h,1) for the telescoping pole…
    this.pole.scale.set(1, Math.max(0.01, s.h - 0.02), 1);
    // …T(0,h,0)·Ry(yaw)·Rx(pitch) for the lantern head.
    this.headPivot.position.set(0, s.h, 0);
    this.headPivot.rotation.set(0, s.yaw, 0);
    this.tiltPivot.rotation.set(s.pitch, 0, 0);

    // A held lamp hides its stand: only the lantern is in the player's hand.
    this.base.visible = !this.held;
    this.pole.visible = !this.held;

    this.root.updateMatrixWorld(true);
    this.tiltPivot.getWorldPosition(this._headPos);
    Lamp.dirFromAngles(s.yaw, s.pitch, this._dir);

    // Lights follow the head (slightly in front of the lens to avoid self-shadowing).
    this.spot.position.copy(this._headPos).addScaledVector(this._dir, 0.17);
    this.spotTarget.position.copy(this._headPos).addScaledVector(this._dir, 6);
    this.spotTarget.updateMatrixWorld();
    this.point.position.copy(this._headPos).addScaledVector(this._dir, 0.17);

    // Intensity: on/off, battery power, low-battery flicker.
    let flick = 1;
    if (this.flicker > 0 && this.on) flick = 0.6 + 0.4 * Math.abs(Math.sin(performance.now() * 0.031)) * (Math.random() > 0.08 ? 1 : 0.2);
    const p = this.on ? this.powerFactor * flick : 0;
    this.spot.intensity = 140 * p;
    this.point.intensity = 2.2 * p;
    this.spot.visible = this.on;
    this.point.visible = this.on;
    const lensBright = this.on ? 0.35 + 0.65 * p : 0.05;
    this.lensMat.color.set(this.color.hex).multiplyScalar(lensBright);
    this.bulbMat.color.set(this.color.hex).multiplyScalar(lensBright);

    // Indicators.
    const showInd = this.indicatorsVisible && !this.held && this.available;
    this.groundRing.visible = showInd;
    this.groundRing.position.set(s.x, 0.02, s.z);
    const pulse = this.selected ? 0.55 + 0.35 * Math.sin(performance.now() * 0.006) : 0.25;
    this.ringMat.opacity = pulse;
    this.arrow.visible = this.indicatorsVisible && this.available && this.selected && !this.held;
    this.arrow.position.copy(this._headPos);
    this.arrow.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
    this.cone.visible = this.coneVisible && this.on && this.available && this.selected;
    this.cone.position.copy(this._headPos);
    this.cone.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
    this.root.visible = this.available;
  }
}
