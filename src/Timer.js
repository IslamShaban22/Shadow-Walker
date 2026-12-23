/**
 * Timer.js — countdown timer (owner: Islam Shaaban).
 * Counts down while the game is running; fires onExpire once at zero.
 */
export class Timer {
  constructor(seconds = 720) {
    this.total = seconds;
    this.remaining = seconds;
    this.elapsed = 0;
    this.running = false;
    this.expired = false;
    this.onExpire = null;
  }

  reset(seconds = this.total) {
    this.total = seconds;
    this.remaining = seconds;
    this.elapsed = 0;
    this.expired = false;
    this.running = false;
  }

  start() {
    this.running = true;
  }

  stop() {
    this.running = false;
  }

  /** Time penalty (e.g. falling into a chasm). */
  penalize(seconds) {
    this.remaining = Math.max(0, this.remaining - seconds);
  }

  update(dt) {
    if (!this.running || this.expired) return;
    this.remaining -= dt;
    this.elapsed += dt;
    if (this.remaining <= 0) {
      this.remaining = 0;
      this.expired = true;
      this.running = false;
      if (this.onExpire) this.onExpire();
    }
  }
}
