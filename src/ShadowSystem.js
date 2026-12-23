/**
 * ShadowSystem.js — shadows as GAMEPLAY (owner: Fares Emad).
 *
 * The renderer draws shadows with shadow maps (see LightingSystem). The puzzle
 * logic needs to ask the same question on the CPU: "is this point inside the
 * lamp's beam, and is something between it and the lamp?". We answer it with
 * the exact same geometry that is rendered:
 *
 *   classify(point, lamp)
 *     1. beam test   — angle between (point − lamp) and the beam direction
 *                      must be inside the SpotLight cone, distance < range
 *     2. occlusion   — a ray from the point toward the lamp; if it hits a
 *                      shadow-casting mesh first, the point is in SHADOW.
 *
 * Because both the depth-map shadows on screen and this ray test use the same
 * meshes, lamp position and transforms, what the player sees is what the
 * puzzle checks — there are no hidden "fake" triggers.
 *
 * It also owns the shared uniforms for two custom shaders:
 *   - HiddenSymbol material: glyphs that glow only under a lamp of a given colour
 *   - Phantom floor material (Room 3): void that turns into a solid platform
 *     exactly where a lamp's shadow falls.
 */
import * as THREE from 'three';
import { SPOT_ANGLE, SPOT_RANGE, SPOT_PENUMBRA, SPOT_DECAY } from './objects/Lamp.js';

const COS_CUT = Math.cos(SPOT_ANGLE);
const COS_PEN = Math.cos(SPOT_ANGLE * (1 - SPOT_PENUMBRA));
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class ShadowSystem {
  constructor() {
    this.raycaster = new THREE.Raycaster();
    this.lamps = [];
    this._v = new THREE.Vector3();
    this._o = new THREE.Vector3();
    this._head = new THREE.Vector3();
    this._dir = new THREE.Vector3();

    // Uniforms shared by every reveal / phantom shader (max 2 lamps).
    this.uniforms = {
      uLampPos: { value: [new THREE.Vector3(), new THREE.Vector3()] },
      uLampDir: { value: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)] },
      uLampOn: { value: [0, 0] },
      uLampKey: { value: [0, 0] },
      uLampPower: { value: [1, 1] },
      uLampIntensity: { value: [0, 0] },
      uLampColor: { value: [new THREE.Color(), new THREE.Color()] },
      uCosCut: { value: COS_CUT },
      uCosPen: { value: COS_PEN },
      uDecay: { value: SPOT_DECAY },
      uRange: { value: SPOT_RANGE },
      uTime: { value: 0 },
    };
  }

  setLamps(lamps) {
    this.lamps = lamps;
  }

  /** Push current lamp state into the shared shader uniforms. */
  update(dt) {
    this.uniforms.uTime.value += dt;
    for (let i = 0; i < 2; i++) {
      const l = this.lamps[i];
      if (!l) {
        this.uniforms.uLampOn.value[i] = 0;
        continue;
      }
      l.spot.getWorldPosition(this.uniforms.uLampPos.value[i]);
      l.getDirection(this.uniforms.uLampDir.value[i]);
      this.uniforms.uLampOn.value[i] = l.on && l.available ? 1 : 0;
      this.uniforms.uLampKey.value[i] = l.colorIndex;
      this.uniforms.uLampPower.value[i] = l.powerFactor;
      this.uniforms.uLampIntensity.value[i] = l.spot.visible ? l.spot.intensity : 0;
      this.uniforms.uLampColor.value[i].copy(l.spot.color);
    }
  }

  /**
   * Spot-cone attenuation of `point` (0 outside the cone … 1 in the core),
   * the same smoothstep(cosOuter, cosPenumbra, cosAngle) the shader uses.
   */
  beamAttenuation(point, lamp) {
    if (!lamp.on || !lamp.available || lamp.powerFactor <= 0) return 0;
    lamp.spot.getWorldPosition(this._head);
    this._v.subVectors(point, this._head);
    const d = this._v.length();
    if (d > SPOT_RANGE || d < 1e-4) return 0;
    lamp.getDirection(this._dir);
    return smooth(COS_CUT, COS_PEN, this._v.dot(this._dir) / d);
  }

  /** Is `point` inside the lamp's beam (attenuation above `minAtt`)? */
  inBeam(point, lamp, minAtt = 0.1) {
    return this.beamAttenuation(point, lamp) > minAtt;
  }

  /**
   * Classify a world point relative to one lamp.
   * Returns { state: 'dark' | 'lit' | 'shadow', occluder: Object3D|null }
   *  dark   — outside the beam (or lamp off)
   *  lit    — in the beam with a clear line to the lamp
   *  shadow — in the beam but blocked by a shadow-casting object
   */
  classify(point, lamp, occluders, minAtt = 0.1) {
    if (!this.inBeam(point, lamp, minAtt)) return { state: 'dark', occluder: null };
    lamp.spot.getWorldPosition(this._head);
    this._v.subVectors(this._head, point);
    const d = this._v.length();
    this._v.divideScalar(d);
    this._o.copy(point).addScaledVector(this._v, 0.03);
    this.raycaster.set(this._o, this._v);
    this.raycaster.near = 0;
    this.raycaster.far = d - 0.25;
    const hits = this.raycaster.intersectObjects(occluders, true);
    for (const h of hits) {
      if (!h.object.castShadow) continue;
      return { state: 'shadow', occluder: h.object };
    }
    return { state: 'lit', occluder: null };
  }

  /**
   * Shadow platform test (Room 3): a point is solid if at least one lamp's
   * beam covers it AND every lamp whose beam covers it is blocked —
   * i.e. the point lies in a real, cast shadow (not mere darkness).
   */
  isShadowPlatform(point, lamps, occluders) {
    let covered = false;
    for (const l of lamps) {
      const c = this.classify(point, l, occluders, 0.25);
      if (c.state === 'lit') return false;
      if (c.state === 'shadow') covered = true;
    }
    return covered;
  }

  /** How strongly a hidden symbol of colour `key` is revealed at `point` (0..1). */
  symbolReveal(point, key, lamps) {
    let r = 0;
    for (const l of lamps) {
      if (l.colorIndex !== key || !this.inBeam(point, l)) continue;
      l.spot.getWorldPosition(this._head);
      const d = this._head.distanceTo(point);
      r = Math.max(r, Math.min(1, (1 - d / SPOT_RANGE) * 1.6) * l.powerFactor);
    }
    return r;
  }

  // ------------------------------------------------------------------
  // Custom shader materials
  // ------------------------------------------------------------------

  /** Glyph that glows only where a lamp of colour `key` shines on it. */
  createSymbolMaterial(texture, key, colorHex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...this.uniforms,
        uMap: { value: texture },
        uKey: { value: key },
        uColor: { value: new THREE.Color(colorHex) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);   // model matrix
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w; // view + projection
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uKey;
        uniform vec3 uColor;
        uniform vec3 uLampPos[2];
        uniform vec3 uLampDir[2];
        uniform float uLampOn[2];
        uniform float uLampKey[2];
        uniform float uLampPower[2];
        uniform float uCosCut;
        uniform float uRange;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          float a = texture2D(uMap, vUv).a;
          float reveal = 0.0;
          for (int i = 0; i < 2; i++) {
            if (uLampOn[i] < 0.5 || abs(uLampKey[i] - uKey) > 0.1) continue;
            vec3 L = vWorld - uLampPos[i];
            float d = length(L);
            float c = dot(L / d, uLampDir[i]);
            float cone = smoothstep(uCosCut, uCosCut + 0.04, c);
            reveal = max(reveal, cone * clamp((1.0 - d / uRange) * 1.6, 0.0, 1.0) * uLampPower[i]);
          }
          float shimmer = 0.85 + 0.15 * sin(uTime * 3.0 + vWorld.x * 4.0 + vWorld.y * 3.0);
          float alpha = a * reveal * shimmer;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor * 1.8, alpha);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }

  /**
   * Phantom floor for the Room 3 abyss. Built on MeshPhongMaterial so it
   * receives the real shadow maps; onBeforeCompile reads the per-pixel direct
   * lighting AFTER shadowing and turns "covered by a beam but unlit" pixels
   * into visible obsidian platforms. Lit pixels show light falling into the
   * void; pixels outside every beam are black abyss.
   */
  createPhantomFloorMaterial() {
    const mat = new THREE.MeshPhongMaterial({ color: 0x8a8a8a, specular: 0x000000, shininess: 1 });
    const shared = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPFWorld;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvPFWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vPFWorld;
          uniform vec3 uLampPos[2];
          uniform vec3 uLampDir[2];
          uniform float uLampOn[2];
          uniform float uLampIntensity[2];
          uniform vec3 uLampColor[2];
          uniform float uCosCut;
          uniform float uCosPen;
          uniform float uDecay;
          uniform float uRange;
          uniform float uTime;
          float pfHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          {
            // Expected UNSHADOWED direct light from every lamp (same model as
            // three.js: spot smoothstep × distance falloff × N·L × Lambert).
            float cover = 0.0;
            vec3 expected = vec3(0.0);
            for (int i = 0; i < 2; i++) {
              if (uLampOn[i] < 0.5) continue;
              vec3 L = vPFWorld - uLampPos[i];
              float d = length(L);
              if (d > uRange) continue;
              float spotAtt = smoothstep(uCosCut, uCosPen, dot(L / d, uLampDir[i]));
              float fall = 1.0 / max(pow(d, uDecay), 0.01);
              float r4 = pow(d / uRange, 4.0);
              fall *= (1.0 - r4) * (1.0 - r4);
              float ndl = clamp(-L.y / d, 0.0, 1.0);
              expected += uLampColor[i] * uLampIntensity[i] * spotAtt * fall * ndl;
              cover = max(cover, step(0.25, spotAtt));
            }
            expected *= diffuseColor.rgb * RECIPROCAL_PI;
            vec3 direct = reflectedLight.directDiffuse;
            float lit = dot(direct, vec3(0.3333));
            float ratio = lit / max(dot(expected, vec3(0.3333)), 1e-4);
            float platform = cover * (1.0 - smoothstep(0.25, 0.55, ratio));
            // Obsidian tiles with a faint cyan seam grid.
            vec2 g = abs(fract(vPFWorld.xz * 1.0) - 0.5);
            float seam = smoothstep(0.47, 0.5, max(g.x, g.y));
            float n = pfHash(floor(vPFWorld.xz * 1.0));
            vec3 platCol = vec3(0.05, 0.055, 0.07) + n * 0.02 + seam * vec3(0.05, 0.35, 0.42);
            // Lit void: light dissolving into mist.
            float mist = 0.55 + 0.45 * sin(vPFWorld.x * 1.7 + uTime * 0.8) * sin(vPFWorld.z * 1.3 - uTime * 0.6);
            vec3 voidLit = (direct * 0.35 + vec3(0.02, 0.015, 0.01)) * mist;
            vec3 voidDark = vec3(0.004, 0.006, 0.01);
            vec3 voidCol = mix(voidDark, voidLit, smoothstep(0.002, 0.05, lit));
            gl_FragColor.rgb = mix(voidCol, platCol, platform);
          }`
        );
    };
    mat.customProgramCacheKey = () => 'phantom-floor-v2';
    return mat;
  }
}
