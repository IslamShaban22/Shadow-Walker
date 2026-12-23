/**
 * Room1.js — TUTORIAL: THE PILLAR (easy).
 *
 * Mechanic: lamp height controls shadow length. With the lamp held high the
 * pillar's shadow dies out on the floor; lowered (and lined up behind the
 * pillar) the shadow stretches across the floor and climbs the far wall.
 *
 * Solve condition (checked every frame with real shadow geometry):
 *   at least 4 of 5 sample points on the wall mark are inside a lamp beam
 *   AND blocked from that lamp by the PILLAR, held for 0.8 s.
 * → the hidden button slides out of the wall → press E → exit door opens.
 */
import * as THREE from 'three';
import { BaseRoom } from './BaseRoom.js';
import { Pillar } from '../objects/Pillar.js';
import { Door } from '../objects/Door.js';
import { FloorButton } from '../objects/Switch.js';
import { HiddenSymbol, Glyphs } from '../objects/HiddenSymbol.js';
import { BatteryCell } from '../objects/BatteryCell.js';

/**
 * Museum plaque. The first line is the title; the rest is short body text.
 * Every line is measured and its font shrunk until it fits inside the board,
 * so text never runs off the edge. A faint emissive copy of the texture keeps
 * the plaque readable in the dark; the lamp makes it fully legible.
 */
export function makePlaque(materials, lines, w = 1.1, h = 0.7) {
  const W = 1024;
  const H = Math.round((W * h) / w);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  // Brass board with a dark engraved border.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#d9b672');
  grad.addColorStop(1, '#b38a45');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#3a2508';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  const margin = 70;
  const maxW = W - margin * 2;
  const n = lines.length;
  const lineH = (H - margin * 2) / n;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1c1104';
  lines.forEach((text, i) => {
    const isTitle = i === 0;
    let size = Math.min(isTitle ? 96 : 72, lineH * (isTitle ? 0.85 : 0.72));
    const font = (s) => `${isTitle ? 'bold ' : ''}${s}px Georgia, 'Times New Roman', serif`;
    ctx.font = font(size);
    while (ctx.measureText(text).width > maxW && size > 18) {
      size -= 2;
      ctx.font = font(size);
    }
    ctx.fillText(text, W / 2, margin + lineH * (i + 0.5));
    if (isTitle && n > 1) {
      ctx.fillRect(W / 2 - 120, margin + lineH - 4, 240, 4);
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const g = new THREE.Group();
  const post = materials.mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 10), 'brass');
  post.position.y = 0.5;
  const face = new THREE.MeshPhongMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.18, specular: 0x000000, shininess: 1 }); // matte: no glare over the text
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), [
    materials.get('brass'), materials.get('brass'), materials.get('brass'), materials.get('brass'),
    face,
    materials.get('brass'),
  ]);
  plate.position.y = 1.0 + h / 2 - 0.05;
  plate.rotation.x = -0.25;
  g.add(post, plate);
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export class Room1 extends BaseRoom {
  constructor(game) {
    super(game, { index: 0, name: 'Room 1 — The Pillar', subtitle: 'Tutorial · Lamp height changes shadow length', z0: 0, length: 16, width: 12, height: 6 });
    const M = this.materials;
    this.buildShell({ nearWall: true, farDoor: { x: 0, width: 2, height: 3.2 } });
    this.spawn = { x: 0, z: -1.6, yaw: 0 };

    // --- The pillar (shadow caster) ---
    this.pillar = new Pillar(M, { x: 1.8, z: -8, radius: 0.45, height: 2.2 });
    this.group.add(this.pillar.group);
    this.pillar.group.traverse((o) => {
      if (o.isMesh) {
        this.occluders.push(o);
        this.raycastTargets.push(o);
      }
    });
    this.collisions.addCircle(1.8, -8, 0.62, { tag: 'pillar' });

    // --- Exit door ---
    this.door = new Door(M, this.collisions, { x: 0, z: -16.2, width: 2, height: 3.2, swing: 1, label: 'Exit to Room 2' });
    this.group.add(this.door.group);
    this.door.group.traverse((o) => o.isMesh && this.raycastTargets.push(o));

    // --- Floor mark: the pillar shadow's TIP must land on it ---
    this.markCenter = new THREE.Vector3(3.4, 0.02, -14.0);
    this.markRadius = 0.55;
    const markMat = new THREE.MeshPhongMaterial({ color: 0x8a6a3a, shininess: 4 });
    const mark = new THREE.Mesh(new THREE.RingGeometry(this.markRadius - 0.08, this.markRadius, 48), markMat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.copy(this.markCenter).setY(0.012);
    mark.receiveShadow = true;
    this.group.add(mark);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), markMat);
    dot.rotation.x = -Math.PI / 2;
    dot.position.copy(this.markCenter).setY(0.013);
    dot.receiveShadow = true;
    this.group.add(dot);
    this.button = new FloorButton(M, { position: this.markCenter.clone().setY(0) });
    this.group.add(this.button.group);
    this.buttonCollider = this.collisions.addBoxCentered(3.4, -14.0, 0.45, 0.45, { enabled: () => this.button.revealed });
    // Probe points along the line pillar → mark: the shadow must cover the
    // mark centre but stop before the far edge (the tip lands on the mark).
    const dir = new THREE.Vector3(this.markCenter.x - 1.8, 0, this.markCenter.z + 8).normalize();
    this.probeNear = this.markCenter.clone().addScaledVector(dir, -0.3);
    this.probeCenter = this.markCenter.clone().addScaledVector(dir, 0.05);
    this.probeFar = this.markCenter.clone().addScaledVector(dir, 1.15);
    this.probeMid = new THREE.Vector3(1.8, 0.02, -8).lerp(this.markCenter, 0.55);
    this.shadowState = 'none';
    this.holdTimer = 0;

    // --- Hint plaques (readable only when lit by the lamp) ---
    const plaque1 = makePlaque(M, ['THE PILLAR', 'Put the shadow tip on the mark', 'Lamp lower = longer shadow', 'Lamp higher = shorter shadow']);
    plaque1.position.set(-1.6, 0, -3.2);
    plaque1.rotation.y = 0.3;
    this.group.add(plaque1);
    plaque1.traverse((o) => o.isMesh && this.raycastTargets.push(o));
    this.collisions.addCircle(-1.6, -3.2, 0.2);
    const plaque2 = makePlaque(M, ['COLOURED LIGHT', 'Press C to reveal', 'hidden marks'], 0.9, 0.55);
    plaque2.position.set(-4.6, 0, -9.5);
    plaque2.rotation.y = -0.9;
    this.group.add(plaque2);
    this.collisions.addCircle(-4.6, -9.5, 0.2);

    // --- Coloured-light secrets ---
    // Cyan: a hint above the wall mark.
    this.addSymbol(new HiddenSymbol(game.shadows, { key: 2, draw: Glyphs.text(['THE TIP', 'FALLS HERE'], { font: 70, arrow: 'down' }), position: new THREE.Vector3(3.4, 2.2, -15.96), normal: new THREE.Vector3(0, 0, 1), size: 1.5 }));
    // Red: marks a hidden spare battery in the west alcove.
    this.addSymbol(new HiddenSymbol(game.shadows, { key: 1, draw: Glyphs.battery(), position: new THREE.Vector3(-5.97, 2.1, -12.2), normal: new THREE.Vector3(1, 0, 0), size: 1.1 }));
    this.cell = new BatteryCell(M, { position: new THREE.Vector3(-5.3, 0, -12.2), amount: 30, hidden: true });
    this.group.add(this.cell.group);
    this.collisions.addBoxCentered(-5.3, -12.2, 0.5, 0.5);
    this.raycastTargets.push(this.cell.group.children[0]);

    // --- Decoration ---
    this.bust(-4.6, -5.0, 0.8);
    this.bust(4.8, -12.5, -0.8);
    this.displayCase(4.6, -4.2);
    this.painting(-5.98, 2.6, -5.5, 1.6, 1.1, Math.PI / 2);
    this.painting(5.98, 2.6, -8.5, 2.0, 1.3, -Math.PI / 2);
    this.painting(-3.6, 2.8, -15.98, 1.6, 1.0, 0);
    this.dust();

    // --- Interactables ---
    this.addInteractable({
      position: new THREE.Vector3(3.4, 1.1, -14.0),
      radius: 2.4,
      label: () => (this.button.revealed && !this.button.pressed ? 'Press the button' : null),
      action: () => {
        if (this.button.doPress()) {
          this.solved = true;
          this.door.open();
          game.audio.play('button');
          game.audio.play('door');
          game.onPuzzleSolved(this);
        }
      },
    });
    this.addInteractable({
      position: new THREE.Vector3(-5.3, 1.1, -12.2),
      radius: 2.2,
      label: () => (this.cell.revealed && !this.cell.taken ? `Take battery cell (+${this.cell.amount}%)` : null),
      action: () => game.collectBattery(this.cell),
    });
  }

  update(dt) {
    super.update(dt);
    this.button.update(dt);
    this.cell.update(dt);
    this.door.update(dt);
    const lamps = this.game.lampCtl.availableLamps();

    // Hidden battery: latch visible once a red beam has revealed it.
    if (!this.cell.revealed && this.game.shadows.symbolReveal(this.cell.position.clone().setY(1.1), 1, lamps) > 0.3) {
      this.cell.revealed = true;
      this.game.audio.play('reveal');
      this.game.ui.toast('A hidden battery cell appears in the red light!');
    }

    if (this.button.revealed) return;
    // --- Puzzle: where is the tip of the PILLAR's shadow? ---
    const inPillarShadow = (p) => lamps.some((l) => {
      const c = this.game.shadows.classify(p, l, this.occluders);
      return c.state === 'shadow' && c.occluder.userData.tag === 'pillar';
    });
    const litByBeam = (p) => lamps.some((l) => this.game.shadows.classify(p, l, this.occluders).state === 'lit');
    const near = inPillarShadow(this.probeNear);
    const center = inPillarShadow(this.probeCenter);
    const farLit = litByBeam(this.probeFar);
    if (center && near && farLit) this.shadowState = 'onMark';
    else if (center && near && !farLit) this.shadowState = inPillarShadow(this.probeFar) ? 'tooLong' : 'notLit';
    else if (!center && (near || inPillarShadow(this.probeMid))) this.shadowState = 'tooShort';
    else if (!center && litByBeam(this.probeCenter)) this.shadowState = 'missed';
    else this.shadowState = 'notLit';

    if (this.shadowState === 'onMark') this.holdTimer += dt;
    else this.holdTimer = Math.max(0, this.holdTimer - dt * 2);
    if (this.holdTimer >= 0.8) {
      this.button.reveal();
      this.game.audio.play('reveal');
      this.game.audio.play('door');
      this.game.ui.toast('The shadow’s tip touched the mark — a button rises from the floor!');
    }
  }

  puzzleStatus() {
    if (this.solved) return 'Solved ✓ — the door to Room 2 is open';
    if (this.button.revealed) return 'Button revealed — walk to it and press E';
    const msg = {
      onMark: 'Shadow tip ON the mark — hold it…',
      tooLong: 'Pillar shadow runs PAST the mark — raise the lamp (R)',
      tooShort: 'Pillar shadow stops SHORT of the mark — lower the lamp (F)',
      missed: 'Pillar shadow misses the mark — move the lamp sideways',
      notLit: 'Light the floor mark with the lamp beam',
      none: '',
    };
    return msg[this.shadowState];
  }

  hint(level) {
    const hints = [
      'Place the lamp on the floor behind the pillar (left click), so lamp → pillar → floor mark form a line.',
      'Aim the beam at the mark (look at it and press T). The status line tells you if the shadow is too short or too long.',
      'Raise the lamp (R) to shorten the shadow, lower it (F / wheel) to stretch it, until only the tip touches the mark.',
      'Standing about 4 m behind the pillar, a height of roughly 3.6–4 m works.',
    ];
    return hints[Math.min(level, hints.length - 1)];
  }
}
