/**
 * CollisionSystem.js — 2D (XZ-plane) collision for the player (owner: Ahmed Elgnainy).
 *
 * The player is a vertical capsule approximated by a circle on the floor
 * plane. Static and dynamic obstacles are axis-aligned boxes or circles.
 * Each collider may have an `enabled()` callback, used by doors (solid only
 * while closed) and by room visibility.
 */
export class CollisionSystem {
  constructor() {
    this.boxes = []; // { minX, maxX, minZ, maxZ, enabled? , tag }
    this.circles = []; // { x, z, r, enabled?, tag }
  }

  addBox(minX, maxX, minZ, maxZ, opts = {}) {
    const b = { minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), ...opts };
    this.boxes.push(b);
    return b;
  }

  /** Box from a centre + size (convenience for meshes built with BoxGeometry). */
  addBoxCentered(x, z, w, d, opts = {}) {
    return this.addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2, opts);
  }

  addCircle(x, z, r, opts = {}) {
    const c = { x, z, r, ...opts };
    this.circles.push(c);
    return c;
  }

  /**
   * Push a circle of radius r at (pos.x, pos.z) out of every collider.
   * Mutates pos. Runs a few iterations so corners resolve cleanly.
   */
  resolve(pos, r) {
    for (let iter = 0; iter < 3; iter++) {
      for (const b of this.boxes) {
        if (b.enabled && !b.enabled()) continue;
        const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            pos.x = cx + (dx / d) * r;
            pos.z = cz + (dz / d) * r;
          } else {
            // Centre inside the box: push out along the shallowest axis.
            const pushL = pos.x - b.minX + r;
            const pushR = b.maxX - pos.x + r;
            const pushB = pos.z - b.minZ + r;
            const pushF = b.maxZ - pos.z + r;
            const m = Math.min(pushL, pushR, pushB, pushF);
            if (m === pushL) pos.x = b.minX - r;
            else if (m === pushR) pos.x = b.maxX + r;
            else if (m === pushB) pos.z = b.minZ - r;
            else pos.z = b.maxZ + r;
          }
        }
      }
      for (const c of this.circles) {
        if (c.enabled && !c.enabled()) continue;
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const rr = r + c.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1e-4;
          pos.x = c.x + (dx / d) * rr;
          pos.z = c.z + (dz / d) * rr;
        }
      }
    }
    return pos;
  }

  /** True if a circle at (x,z) with radius r overlaps any enabled collider. */
  overlaps(x, z, r) {
    for (const b of this.boxes) {
      if (b.enabled && !b.enabled()) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
    }
    for (const c of this.circles) {
      if (c.enabled && !c.enabled()) continue;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2) return true;
    }
    return false;
  }
}
