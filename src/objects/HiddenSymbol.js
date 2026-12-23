/**
 * HiddenSymbol.js — glyphs painted with "invisible ink" that only glow under
 * a lamp of a matching colour (creativity bonus: coloured light reveals
 * different hidden symbols).
 *
 * Rendering is done per pixel by ShadowSystem.createSymbolMaterial (the glyph
 * lights up exactly where the coloured beam touches it). For gameplay
 * (e.g. the final exit seal) ShadowSystem.symbolReveal() evaluates the same
 * formula on the CPU.
 */
import * as THREE from 'three';
import { glyphTexture } from '../utils/textures.js';
import { LAMP_COLORS } from './Lamp.js';

export class HiddenSymbol {
  /**
   * @param shadowSystem ShadowSystem (provides the shader)
   * @param opts.key      colour index (1 = red, 2 = cyan)
   * @param opts.draw     (ctx, size) => void painter
   * @param opts.position world position
   * @param opts.normal   facing direction
   * @param opts.size     width/height in metres
   */
  constructor(shadowSystem, { key, draw, position, normal, size = 1.2, up = null }) {
    this.key = key;
    this.position = position.clone();
    this.reveal = 0;
    this.everRevealed = false;
    const tex = glyphTexture(draw);
    const mat = shadowSystem.createSymbolMaterial(tex, key, LAMP_COLORS[key].hex);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    this.mesh.position.copy(position);
    if (up) this.mesh.up.copy(up);
    this.mesh.lookAt(position.clone().add(normal));
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 3;
  }
}

/** Common painters for glyphs. */
export const Glyphs = {
  text(lines, { font = 64, arrow = null } = {}) {
    return (c, s) => {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `bold ${font}px Georgia, serif`;
      const lh = font * 1.25;
      const start = s / 2 - ((lines.length - 1) * lh) / 2 + (arrow ? -font * 0.6 : 0);
      lines.forEach((l, i) => c.fillText(l, s / 2, start + i * lh));
      if (arrow === 'down') {
        const y = start + lines.length * lh;
        c.beginPath();
        c.moveTo(s / 2 - 50, y - 20);
        c.lineTo(s / 2 + 50, y - 20);
        c.lineTo(s / 2, y + 50);
        c.closePath();
        c.fill();
      }
    };
  },
  circleMark(label) {
    return (c, s) => {
      c.lineWidth = 18;
      c.beginPath();
      c.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 6;
      c.setLineDash([20, 18]);
      c.beginPath();
      c.arc(s / 2, s / 2, s * 0.26, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      if (label) {
        c.font = 'bold 54px Georgia, serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, s / 2, s / 2);
      }
    };
  },
  sigil() {
    return (c, s) => {
      c.lineWidth = 14;
      c.beginPath();
      c.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2);
      c.stroke();
      // Seven-pointed star (unicursal).
      c.beginPath();
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI / 2 + ((i * 3) % n) * ((Math.PI * 2) / n);
        const x = s / 2 + Math.cos(a) * s * 0.36;
        const y = s / 2 + Math.sin(a) * s * 0.36;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.beginPath();
      c.arc(s / 2, s / 2, s * 0.08, 0, Math.PI * 2);
      c.fill();
    };
  },
  battery() {
    return (c, s) => {
      c.lineWidth = 14;
      c.strokeRect(s * 0.3, s * 0.22, s * 0.4, s * 0.62);
      c.fillRect(s * 0.42, s * 0.14, s * 0.16, s * 0.08);
      c.beginPath();
      c.moveTo(s * 0.54, s * 0.3);
      c.lineTo(s * 0.4, s * 0.55);
      c.lineTo(s * 0.52, s * 0.55);
      c.lineTo(s * 0.46, s * 0.78);
      c.lineTo(s * 0.62, s * 0.48);
      c.lineTo(s * 0.5, s * 0.48);
      c.closePath();
      c.fill();
    };
  },
};
