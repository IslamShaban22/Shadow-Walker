/**
 * mirrors.js — beam / mirror geometry (pure maths, no rendering).
 *
 * Law of reflection:  r = d − 2 (d·n) n
 *   d = incoming unit direction, n = unit mirror normal, r = reflected direction.
 * A mirror is a tall oval panel (half-width `hw`, half-height `hh`) that
 * turns about the vertical axis, so its normal is n = (sin yaw, 0, cos yaw).
 */
import * as THREE from 'three';

const _t = new THREE.Vector3();
const _p = new THREE.Vector3();

export function mirrorNormal(yaw, out = new THREE.Vector3()) {
  return out.set(Math.sin(yaw), 0, Math.cos(yaw));
}

export function reflect(d, n, out = new THREE.Vector3()) {
  return out.copy(d).addScaledVector(n, -2 * d.dot(n));
}

/** Distance along the ray to the mirror panel, or −1 if it misses. */
export function hitMirror(origin, dir, m) {
  const n = mirrorNormal(m.yaw, new THREE.Vector3());
  const dn = dir.dot(n);
  if (Math.abs(dn) < 1e-4) return -1;
  const t = _t.copy(m.center).sub(origin).dot(n) / dn;
  if (t < 0.05) return -1;
  _p.copy(origin).addScaledVector(dir, t).sub(m.center);
  const u = _p.x * Math.cos(m.yaw) - _p.z * Math.sin(m.yaw); // along the panel's width
  const v = _p.y; // along its height
  return (u / m.hw) ** 2 + (v / m.hh) ** 2 <= 1 ? t : -1;
}

/**
 * Follow a beam through the mirrors.
 *  blockT(origin, dir, far) → distance to the first wall/pillar hit, or Infinity.
 * Returns { points: Vector3[], mirrorsHit: number[] }.
 */
export function traceBeam(origin, dir, mirrors, blockT, { maxBounces = 4, maxLen = 60 } = {}) {
  const points = [origin.clone()];
  const mirrorsHit = [];
  const o = origin.clone();
  const d = dir.clone().normalize();
  let skip = -1;
  for (let b = 0; b <= maxBounces; b++) {
    let tM = Infinity;
    let mi = -1;
    mirrors.forEach((m, i) => {
      if (i === skip) return;
      const t = hitMirror(o, d, m);
      if (t > 0 && t < tM) {
        tM = t;
        mi = i;
      }
    });
    const far = Math.min(tM, maxLen);
    const tB = blockT(o, d, far);
    if (mi >= 0 && tM < tB) {
      const p = o.clone().addScaledVector(d, tM);
      points.push(p);
      mirrorsHit.push(mi);
      const n = mirrorNormal(mirrors[mi].yaw, new THREE.Vector3());
      if (d.dot(n) > 0) n.negate(); // two-sided mirror: use the face the beam hits
      reflect(d, n, d);
      o.copy(p);
      skip = mi;
    } else {
      points.push(o.clone().addScaledVector(d, Math.min(tB, maxLen)));
      break;
    }
  }
  return { points, mirrorsHit };
}

/** Does the segment a→b pass through a vertical column (centre c, radius r, y0…y1)? */
export function segmentHitsColumn(a, b, c, r, y0, y1) {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 1e-9 ? ((c.x - a.x) * abx + (c.z - a.z) * abz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + abx * t;
  const pz = a.z + abz * t;
  const py = a.y + (b.y - a.y) * t;
  return Math.hypot(px - c.x, pz - c.z) <= r && py >= y0 && py <= y1;
}