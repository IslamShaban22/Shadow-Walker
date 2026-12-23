/**
 * LightingSystem.js — renderer lighting + shadow-map configuration (owner: Fares Emad).
 *
 * Responsibilities:
 *  - WebGLRenderer shadow mapping on/off, filter type (PCF soft vs. basic hard)
 *  - Per-light shadow map resolution & frustum (quality presets)
 *  - The very dim ambient "moonlight" so the museum is never pitch black
 *  - Fog and tone mapping for the atmosphere
 *
 * Shadow mapping recap (what the GPU does every frame):
 *  1. For each shadow-casting light, render the scene's depth from the light's
 *     point of view into a depth texture (the shadow map). Spot lights use a
 *     perspective shadow camera matching the cone; point lights render a cube.
 *  2. When shading a pixel, transform it into the light's clip space and
 *     compare its depth with the stored depth: farther ⇒ in shadow.
 *  3. PCF (percentage-closer filtering) takes several jittered comparisons
 *     around the sample (Vogel disk, radius = shadow.radius) and averages them,
 *     producing soft penumbra edges instead of hard aliased ones.
 */
import * as THREE from 'three';

export const SHADOW_PRESETS = {
  low: { spotSize: 1024, pointSize: 256, pointShadows: false, label: 'Low' },
  medium: { spotSize: 2048, pointSize: 256, pointShadows: false, label: 'Medium' },
  high: { spotSize: 2048, pointSize: 512, pointShadows: true, label: 'High' },
};

export class LightingSystem {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.quality = 'medium';
    this.softShadows = true;
    this.lamps = [];

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Dim cold "moonlight" fill — the lamp must remain the dominant light.
    this.ambient = new THREE.HemisphereLight(0x5a6a88, 0x1a120c, 0.22);
    scene.add(this.ambient);
    scene.fog = new THREE.FogExp2(0x050608, 0.03);
    scene.background = new THREE.Color(0x050608);
  }

  registerLamp(lamp) {
    this.lamps.push(lamp);
    this.applyToLamp(lamp);
  }

  applyToLamp(lamp) {
    const p = SHADOW_PRESETS[this.quality];
    const radius = this.softShadows ? 3.5 : 0;
    const set = (light, size) => {
      if (light.shadow.mapSize.x !== size) {
        light.shadow.mapSize.set(size, size);
        if (light.shadow.map) {
          light.shadow.map.dispose();
          light.shadow.map = null;
        }
      }
      light.shadow.radius = radius;
    };
    set(lamp.spot, p.spotSize);
    set(lamp.point, p.pointSize);
    lamp.spot.castShadow = true;
    lamp.point.castShadow = p.pointShadows;
  }

  setQuality(q) {
    if (!SHADOW_PRESETS[q]) return;
    this.quality = q;
    for (const l of this.lamps) this.applyToLamp(l);
    this._recompile();
  }

  /** Toggle PCF soft shadows vs. hard (basic) shadow maps. */
  setSoftShadows(on) {
    this.softShadows = on;
    this.renderer.shadowMap.type = on ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    for (const l of this.lamps) this.applyToLamp(l);
    this._recompile();
  }

  _recompile() {
    this.scene.traverse((o) => {
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) m.needsUpdate = true;
      }
    });
  }
}
