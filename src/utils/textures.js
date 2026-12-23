/**
 * textures.js — procedural texture generator (owner: Fares Emad).
 *
 * Every texture in the game is painted at start-up on a <canvas>, so the
 * project needs no external image files and runs offline. Each generator
 * returns { map, bump } — a colour texture plus a grayscale bump map that the
 * Phong / Standard materials use for per-pixel surface relief.
 */
import * as THREE from 'three';

// Deterministic PRNG so textures look identical every run.
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function toTexture(canvas, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sprinkle per-pixel noise onto a canvas (cheap grain). */
function grain(ctx, size, amount, rnd) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

/** Stone block wall: staggered blocks with mortar lines. */
export function stoneTexture(size = 512) {
  const rnd = mulberry32(11);
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');
  c.fillStyle = '#4a4640';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#202020';
  b.fillRect(0, 0, size, size);
  const rows = 6;
  const bh = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3;
    const bw = size / cols;
    const off = r % 2 ? bw / 2 : 0;
    for (let k = -1; k <= cols; k++) {
      const x = k * bw + off;
      const shade = 70 + rnd() * 35;
      c.fillStyle = `rgb(${shade + 8},${shade + 4},${shade - 4})`;
      c.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
      const bs = 150 + rnd() * 60;
      b.fillStyle = `rgb(${bs},${bs},${bs})`;
      b.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
      // cracks / chips
      for (let s = 0; s < 6; s++) {
        c.fillStyle = `rgba(20,18,15,${0.15 + rnd() * 0.2})`;
        const cx = x + rnd() * bw;
        const cy = r * bh + rnd() * bh;
        c.fillRect(cx, cy, 2 + rnd() * 10, 1 + rnd() * 3);
      }
    }
  }
  grain(c, size, 26, rnd);
  grain(b, size, 40, rnd);
  return { map: toTexture(col), bump: toTexture(bmp, [1, 1], false) };
}

/** Old wooden floor planks. */
export function woodTexture(size = 512) {
  const rnd = mulberry32(23);
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');
  const planks = 6;
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    const base = 70 + rnd() * 30;
    c.fillStyle = `rgb(${base + 40},${base + 18},${base - 10})`;
    c.fillRect(p * pw, 0, pw, size);
    b.fillStyle = '#9a9a9a';
    b.fillRect(p * pw, 0, pw, size);
    // grain lines
    for (let g = 0; g < 26; g++) {
      const gx = p * pw + rnd() * pw;
      c.strokeStyle = `rgba(40,22,10,${0.12 + rnd() * 0.2})`;
      c.lineWidth = 1 + rnd() * 2;
      c.beginPath();
      c.moveTo(gx, 0);
      for (let y = 0; y <= size; y += 32) c.lineTo(gx + Math.sin(y * 0.02 + g) * 3, y);
      c.stroke();
    }
    // plank gaps and end joints
    c.fillStyle = '#1c120a';
    c.fillRect(p * pw, 0, 3, size);
    b.fillStyle = '#101010';
    b.fillRect(p * pw, 0, 3, size);
    const joint = rnd() * size;
    c.fillRect(p * pw, joint, pw, 3);
    b.fillRect(p * pw, joint, pw, 3);
  }
  grain(c, size, 18, rnd);
  return { map: toTexture(col), bump: toTexture(bmp, [1, 1], false) };
}

/** Brushed / aged metal. */
export function metalTexture(size = 256, tint = [150, 150, 158]) {
  const rnd = mulberry32(37);
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');
  c.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const y = rnd() * size;
    const a = rnd() * 0.12;
    c.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    c.fillRect(0, y, size, 1);
    b.fillStyle = `rgba(${rnd() > 0.5 ? 255 : 0},0,0,0.05)`;
  }
  // rust / tarnish blotches
  for (let i = 0; i < 18; i++) {
    c.fillStyle = `rgba(90,55,30,${0.05 + rnd() * 0.1})`;
    c.beginPath();
    c.arc(rnd() * size, rnd() * size, 4 + rnd() * 18, 0, Math.PI * 2);
    c.fill();
  }
  grain(b, size, 30, rnd);
  return { map: toTexture(col), bump: toTexture(bmp, [1, 1], false) };
}

/** Pale marble for the pillar. */
export function marbleTexture(size = 512) {
  const rnd = mulberry32(51);
  const col = makeCanvas(size);
  const c = col.getContext('2d');
  c.fillStyle = '#c9c3b6';
  c.fillRect(0, 0, size, size);
  for (let v = 0; v < 14; v++) {
    c.strokeStyle = `rgba(80,75,70,${0.08 + rnd() * 0.18})`;
    c.lineWidth = 1 + rnd() * 3;
    c.beginPath();
    let x = rnd() * size;
    c.moveTo(x, 0);
    for (let y = 0; y <= size; y += 16) {
      x += (rnd() - 0.5) * 22;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  grain(c, size, 14, rnd);
  return { map: toTexture(col), bump: toTexture(col, [1, 1], false) };
}

/** Plaster projection screen / panel surfaces. */
export function plasterTexture(size = 256) {
  const rnd = mulberry32(67);
  const col = makeCanvas(size);
  const c = col.getContext('2d');
  c.fillStyle = '#bdb6a8';
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    c.fillStyle = `rgba(90,80,70,${rnd() * 0.06})`;
    c.beginPath();
    c.arc(rnd() * size, rnd() * size, 5 + rnd() * 30, 0, Math.PI * 2);
    c.fill();
  }
  grain(c, size, 16, rnd);
  return { map: toTexture(col), bump: toTexture(col, [1, 1], false) };
}

/** Heavy panelled door wood. */
export function doorTexture(size = 256) {
  const rnd = mulberry32(79);
  const col = makeCanvas(size);
  const c = col.getContext('2d');
  c.fillStyle = '#4a2c17';
  c.fillRect(0, 0, size, size);
  for (let g = 0; g < 50; g++) {
    c.strokeStyle = `rgba(20,10,4,${0.1 + rnd() * 0.15})`;
    c.beginPath();
    const y = rnd() * size;
    c.moveTo(0, y);
    c.lineTo(size, y + (rnd() - 0.5) * 8);
    c.stroke();
  }
  // recessed panels
  c.strokeStyle = 'rgba(15,8,3,0.8)';
  c.lineWidth = 6;
  c.strokeRect(24, 20, size / 2 - 36, size / 2 - 30);
  c.strokeRect(size / 2 + 12, 20, size / 2 - 36, size / 2 - 30);
  c.strokeRect(24, size / 2 + 10, size / 2 - 36, size / 2 - 30);
  c.strokeRect(size / 2 + 12, size / 2 + 10, size / 2 - 36, size / 2 - 30);
  grain(c, size, 14, rnd);
  return { map: toTexture(col), bump: toTexture(col, [1, 1], false) };
}

/**
 * Text / glyph mask for hidden symbols (white on transparent).
 * draw(ctx, size) paints the symbol.
 */
export function glyphTexture(draw, size = 512) {
  const col = makeCanvas(size);
  const c = col.getContext('2d');
  c.clearRect(0, 0, size, size);
  c.fillStyle = '#fff';
  c.strokeStyle = '#fff';
  draw(c, size);
  const t = new THREE.CanvasTexture(col);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
