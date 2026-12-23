/**
 * MaterialLibrary.js — all surface materials (owner: Fares Emad).
 *
 * Each material key has TWO variants:
 *   - Phong  (THREE.MeshPhongMaterial)    : classic Phong reflection model —
 *             ambient + diffuse (Lambert N·L) + specular ((R·V)^shininess).
 *   - PBR    (THREE.MeshStandardMaterial) : roughness / metalness workflow.
 * The game starts in Phong mode (as in the proposal); the pause menu can swap
 * every registered mesh to the PBR variant live, which is a nice way to
 * compare the two lighting models during the presentation.
 */
import * as THREE from 'three';
import * as TX from './utils/textures.js';

export class MaterialLibrary {
  constructor() {
    this.mode = 'phong';
    this.records = []; // { mesh, key }
    this.variants = {}; // key -> { phong, pbr }
    this._build();
  }

  _tex(gen, repeat) {
    const t = gen();
    t.map.repeat.set(repeat[0], repeat[1]);
    t.bump.repeat.set(repeat[0], repeat[1]);
    return t;
  }

  _def(key, { tex, color = 0xffffff, specular = 0x111111, shininess = 10, roughness = 0.8, metalness = 0, bumpScale = 1, emissive = 0x000000, emissiveIntensity = 1 }) {
    const common = { color, emissive, emissiveIntensity };
    if (tex) {
      common.map = tex.map;
      common.bumpMap = tex.bump;
      common.bumpScale = bumpScale;
    }
    this.variants[key] = {
      phong: new THREE.MeshPhongMaterial({ ...common, specular, shininess }),
      pbr: new THREE.MeshStandardMaterial({ ...common, roughness, metalness }),
    };
  }

  _build() {
    // Stone walls: rough, almost no specular highlight.
    this._def('stone', { tex: this._tex(TX.stoneTexture, [1, 1]), specular: 0x0a0a0a, shininess: 4, roughness: 0.95, bumpScale: 2.5 });
    this._def('stoneDark', { tex: this._tex(TX.stoneTexture, [1, 1]), color: 0x8a8580, specular: 0x080808, shininess: 4, roughness: 0.95, bumpScale: 2 });
    // Wooden floor: some varnish sheen.
    this._def('wood', { tex: this._tex(TX.woodTexture, [1, 1]), specular: 0x2a2218, shininess: 22, roughness: 0.6, bumpScale: 1.2 });
    this._def('ceiling', { tex: this._tex(TX.plasterTexture, [1, 1]), color: 0x6a655c, specular: 0x050505, shininess: 2, roughness: 1 });
    // Pillar: polished marble — moderate, broad highlight.
    this._def('pillar', { tex: this._tex(TX.marbleTexture, [1, 2]), specular: 0x444444, shininess: 45, roughness: 0.35, bumpScale: 0.3 });
    // Metal ring: bright tight specular (high shininess) / high metalness.
    this._def('metalRing', { tex: this._tex(() => TX.metalTexture(256, [176, 160, 120]), [8, 1]), color: 0xd9c38a, specular: 0xfff1c8, shininess: 120, roughness: 0.25, metalness: 0.95, bumpScale: 0.4 });
    // Pendulums: darker iron.
    this._def('metalPendulum', { tex: this._tex(() => TX.metalTexture(256, [120, 122, 130]), [2, 2]), color: 0x9aa0aa, specular: 0xbbbbbb, shininess: 80, roughness: 0.35, metalness: 0.9, bumpScale: 0.5 });
    this._def('iron', { tex: this._tex(() => TX.metalTexture(256, [80, 80, 86]), [1, 1]), color: 0x777777, specular: 0x666666, shininess: 50, roughness: 0.5, metalness: 0.8 });
    this._def('brass', { color: 0xb08d57, specular: 0xffe0a0, shininess: 90, roughness: 0.3, metalness: 1 });
    // Doors: heavy dark wood with lacquer.
    this._def('door', { tex: this._tex(TX.doorTexture, [1, 1]), specular: 0x221a12, shininess: 18, roughness: 0.65, bumpScale: 1.5 });
    // Interactive switch: painted metal with emissive hint.
    this._def('switch', { color: 0x8a1c1c, specular: 0xff9a9a, shininess: 70, roughness: 0.3, metalness: 0.4, emissive: 0x200000 });
    this._def('switchLit', { color: 0x2c8a3c, specular: 0xaaffaa, shininess: 70, roughness: 0.3, metalness: 0.4, emissive: 0x0c5a18 });
    this._def('plaster', { tex: this._tex(TX.plasterTexture, [1, 1]), color: 0xf0ebe0, specular: 0x111111, shininess: 6, roughness: 0.9 });
    this._def('velvet', { color: 0x4a0f14, specular: 0x050505, shininess: 3, roughness: 1 });
    this._def('glass', { color: 0x9fb8c0, specular: 0xffffff, shininess: 140, roughness: 0.05, metalness: 0.1 });
    // Make the glass variants transparent.
    for (const m of Object.values(this.variants.glass)) {
      m.transparent = true;
      m.opacity = 0.18;
      m.depthWrite = false;
    }
  }

  /** Assign the current variant of `key` to a mesh and remember it for mode switches. */
  apply(mesh, key) {
    const v = this.variants[key];
    if (!v) throw new Error(`Unknown material key ${key}`);
    mesh.material = v[this.mode];
    const existing = this.records.find((r) => r.mesh === mesh);
    if (existing) existing.key = key;
    else this.records.push({ mesh, key });
    return mesh;
  }

  /** Create a mesh with a library material. */
  mesh(geometry, key) {
    const m = new THREE.Mesh(geometry);
    return this.apply(m, key);
  }

  get(key) {
    return this.variants[key][this.mode];
  }

  /** Swap every registered mesh between 'phong' and 'pbr'. */
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    for (const r of this.records) r.mesh.material = this.variants[r.key][mode];
  }
}
