/**
 * BatterySystem.js — draining lamp battery.
 *
 * - Drains while lamps are ON (proportional to the number of lit lamps).
 * - Below 20 %: warning, lamp flicker and dimming (shadows grow weaker).
 * - At 0 %: every lamp dies; after a few seconds of darkness → Game Over.
 * - Battery cells found in the rooms recharge it.
 */
import { clamp } from './utils/helpers.js';

export const LOW_BATTERY = 20;

export class BatterySystem {
  constructor() {
    this.level = 100;
    this.drainPerLampPerSecond = 0.2;
    this.depletedTime = 0;
    this.darknessGrace = 4;
    this.onDepleted = null;
    this.onLowWarning = null;
    this._warned = false;
    this._dead = false;
  }

  reset(drain = this.drainPerLampPerSecond) {
    this.level = 100;
    this.drainPerLampPerSecond = drain;
    this.depletedTime = 0;
    this._warned = false;
    this._dead = false;
  }

  get isLow() {
    return this.level <= LOW_BATTERY;
  }

  get isEmpty() {
    return this.level <= 0;
  }

  /** Light output multiplier for lamps (dims below 20 %). */
  get powerFactor() {
    if (this.level <= 0) return 0;
    if (this.level >= LOW_BATTERY) return 1;
    return 0.45 + 0.55 * (this.level / LOW_BATTERY);
  }

  recharge(amount) {
    this.level = clamp(this.level + amount, 0, 100);
    if (this.level > LOW_BATTERY) this._warned = false;
    this.depletedTime = 0;
  }

  update(dt, litLamps) {
    if (this._dead) return;
    this.level = clamp(this.level - litLamps * this.drainPerLampPerSecond * dt, 0, 100);
    if (this.isLow && !this._warned) {
      this._warned = true;
      if (this.onLowWarning) this.onLowWarning();
    }
    if (this.isEmpty) {
      this.depletedTime += dt;
      if (this.depletedTime >= this.darknessGrace) {
        this._dead = true;
        if (this.onDepleted) this.onDepleted();
      }
    }
  }
}
